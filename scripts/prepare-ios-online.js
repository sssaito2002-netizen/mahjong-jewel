'use strict';
// Render's existing build command is node scripts/bundle.js. Keep all other
// builds network-free, and download ONLY Apple's official public trust roots.
const path=require('node:path'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{X509Certificate}=require('node:crypto');
const root=path.resolve(__dirname,'..');
execFileSync('npm',['install','--omit=dev','--no-audit','--no-fund','--fetch-retries=2'],{cwd:root,stdio:'inherit'});
const dest=path.join(root,'online/apple-roots');fs.mkdirSync(dest,{recursive:true});
for(const version of ['G2','G3']){
 const file='AppleRootCA-'+version+'.cer',out=path.join(dest,file);
 execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--max-time','40','--output',out,'https://www.apple.com/certificateauthority/'+file],{stdio:'inherit'});
 const cert=new X509Certificate(fs.readFileSync(out));
 if(!cert.ca||!cert.verify(cert.publicKey)||!cert.subject.includes('Apple Root CA - '+version))throw Error('Unexpected Apple root certificate '+version);
}
console.log('Apple App Store Server verification dependencies ready');
