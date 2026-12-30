'use strict';
// Live access is granted only by Apple's signed subscription data and a fresh
// App Store Server API status lookup. No preview password or client flag.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const BUNDLE='net.mahjongmania.houseki',PRODUCT=BUNDLE+'.online_monthly',APP_ID=6852732938;
const TTL=10*60*1000;
class EntitlementError extends Error { constructor(message,status=403){super(message);this.status=status;} }
function verifyActiveTransaction(tx,originalId,environment,now) {
 if(!tx || tx.bundleId!==BUNDLE || tx.productId!==PRODUCT || tx.environment!==environment ||
    tx.originalTransactionId!==originalId || tx.type!=='Auto-Renewable Subscription' ||
    tx.revocationDate!=null || tx.isUpgraded===true || !Number.isFinite(tx.expiresDate) || tx.expiresDate<=now ||
    typeof tx.originalTransactionId!=='string' || !/^\d{1,40}$/.test(tx.originalTransactionId))
    throw new EntitlementError('有効なオンライン対戦の契約を確認できません。');
 return tx;
}
// Export pure verification orchestration for tests; actual production dependencies
// are constructed solely from the server's trusted configuration, never request data.
function createVerifier({instances,now=Date.now,subjectKey=crypto.randomBytes(32)}) {
 return async signedTransaction=>{
  if(typeof signedTransaction!=='string'||signedTransaction.length>24000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(signedTransaction))throw new EntitlementError('購入情報が不正です。');
  let hint;try{hint=JSON.parse(Buffer.from(signedTransaction.split('.')[1],'base64url'));}catch{throw new EntitlementError('購入情報が不正です。');}
  // Untrusted environment is only a routing hint. The selected verifier checks it cryptographically.
  const instance=instances.get(hint.environment);
  if(!instance)throw new EntitlementError('購入環境が不正です。');
  let submitted;try{submitted=await instance.verifier.verifyAndDecodeTransaction(signedTransaction);}catch{throw new EntitlementError('Appleの購入情報を確認できません。');}
  if(submitted.bundleId!==BUNDLE || submitted.productId!==PRODUCT || submitted.environment!==hint.environment ||
      submitted.type!=='Auto-Renewable Subscription'||typeof submitted.originalTransactionId!=='string'||!/^\d{1,40}$/.test(submitted.originalTransactionId))
    throw new EntitlementError('対象の契約ではありません。');
  let statuses;try{statuses=await instance.client.getAllSubscriptionStatuses(submitted.originalTransactionId);}catch{throw new EntitlementError('Appleの契約状況を確認できません。時間をおいて再試行してください。',503);}
  // ACTIVE=1. Cancelled auto-renewal retains access until its paid expiration;
  // expired, billing retry, grace (not offered at launch), revoked do not.
  for(const item of (statuses.data||[]).flatMap(group=>group.lastTransactions||[])){
   if(item.status!==1||item.originalTransactionId!==submitted.originalTransactionId||!item.signedTransactionInfo)continue;
   try{
    const latest=await instance.verifier.verifyAndDecodeTransaction(item.signedTransactionInfo);
    verifyActiveTransaction(latest,submitted.originalTransactionId,hint.environment,now());
    // Only a boot-scoped anonymous identifier is retained in memory.
    // Neither the transaction ID, signed receipt nor Apple account details
    // are stored or written to logs.
    const anonymous=crypto.createHmac('sha256',subjectKey).update(hint.environment+':'+latest.originalTransactionId).digest('hex');
    return {subject:hint.environment+':'+anonymous,environment:hint.environment,expiresAt:latest.expiresDate};
   }catch{/* other products/statuses must never grant access */}
  }
  throw new EntitlementError('オンライン対戦の契約が未購入・期限切れ・無効です。');
 };
}
function configuredVerifier(env=process.env){
 const key=env.APPLE_IAP_KEY_P8_BASE64, file=env.APPLE_IAP_KEY_FILE, keyId=env.APPLE_IAP_KEY_ID,issuer=env.APPLE_IAP_ISSUER_ID;
 if((!key&&!file)||!keyId||!issuer||env.IOS_ONLINE_ENABLED!=='true')return null;
 try{
  const {AppStoreServerAPIClient,SignedDataVerifier,Environment}=require('@apple/app-store-server-library');
  const encodedKey=file?fs.readFileSync(file,'utf8'):Buffer.from(key,'base64').toString('utf8');crypto.createPrivateKey(encodedKey);
  const roots=['AppleRootCA-G2.cer','AppleRootCA-G3.cer'].map(name=>fs.readFileSync(path.join(__dirname,'apple-roots',name)));
  const instances=new Map();
  for(const e of [Environment.PRODUCTION,Environment.SANDBOX]){
   instances.set(e,{client:new AppStoreServerAPIClient(encodedKey,keyId,issuer,BUNDLE,e),
      verifier:new SignedDataVerifier(roots,true,e,BUNDLE,e===Environment.PRODUCTION?APP_ID:undefined)});
  }
  return createVerifier({instances});
 }catch{console.error('iOS online purchase verification configuration is unavailable');return null;}
}
function createSessions({verify=configuredVerifier(),now=Date.now,secureCookie=true}={}){
 const sessions=new Map();
 function prune(){for(const [key,value] of sessions)if(value.expiresAt<=now())sessions.delete(key);}
 async function issue(jws){
  if(!verify)throw new EntitlementError('オンライン対戦は準備中です。',503);
  const result=await verify(jws);prune();
  if(!result||!['Production','Sandbox'].includes(result.environment)||typeof result.subject!=='string'||!Number.isFinite(result.expiresAt)||result.expiresAt<=now())throw new EntitlementError('有効な契約がありません。');
  // One subscription can occupy one seat in a room; short-lived cookies
  // are rotated but the seat survives reconnection.
  const expiresAt=Math.min(result.expiresAt,now()+TTL), token=crypto.randomBytes(32).toString('hex');
  const owned=[...sessions].filter(([,v])=>v.subject===result.subject);
  while(owned.length>=3)sessions.delete(owned.shift()[0]);
  if(sessions.size>=4000)throw new EntitlementError('接続が混み合っています。',503);
  sessions.set(token,{subject:result.subject,environment:result.environment,expiresAt});
  return {expiresAt,cookie:'houseki-ios='+token+'; Path=/ios; HttpOnly; SameSite=Strict; Max-Age='+Math.max(1,Math.floor((expiresAt-now())/1000))+(secureCookie?'; Secure':'')};
 }
 function authorize(req){
  prune();const token=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>/^houseki-ios=[0-9a-f]{64}$/.test(v))?.slice(12);
  return token?sessions.get(token)||null:null;
 }
 return {available:!!verify, issue, authorize, prune};
}
module.exports={BUNDLE,PRODUCT,APP_ID,TTL,EntitlementError,verifyActiveTransaction,createVerifier,configuredVerifier,createSessions};
