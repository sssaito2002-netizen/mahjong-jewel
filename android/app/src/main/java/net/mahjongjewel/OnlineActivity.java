package net.mahjongjewel;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Insets;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.io.ByteArrayInputStream;

/** Online play remains inside the app, in a WebView without the local Android bridge. */
public final class OnlineActivity extends Activity {
    private WebView web;
    private LinearLayout error;
    private String currentUrl = OnlineNavigation.DEFAULT_URL;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String requested = state != null ? state.getString("onlineUrl") : getIntent().getStringExtra("url");
        if (OnlineNavigation.allows(requested)) currentUrl = requested;
        LinearLayout root = new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(0xff0b1830);
        Button back = new Button(this);back.setText("アプリに戻る");back.setOnClickListener(v -> finish());root.addView(back);
        ProgressBar progress = new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);root.addView(progress,new LinearLayout.LayoutParams(-1,6));
        error = new LinearLayout(this);error.setOrientation(LinearLayout.VERTICAL);error.setVisibility(View.GONE);
        TextView note = new TextView(this);note.setTextColor(0xffe1ebf8);note.setText("オンライン対戦に接続できませんでした。通信状態を確認して、もう一度接続してください。");note.setPadding(24,24,24,24);error.addView(note);
        Button retry = new Button(this);retry.setText("再接続");retry.setOnClickListener(v -> load(currentUrl));error.addView(retry);root.addView(error);
        web = new WebView(this);WebSettings settings = web.getSettings();settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        // Deliberately no addJavascriptInterface: remote pages do not receive native privileges.
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
                String url=request.getUrl().toString();
                if (!OnlineNavigation.allows(url)) return true;
                if (request.isForMainFrame() && OnlineNavigation.returnsHome(url)) { finish();return true; }
                if (request.isForMainFrame()) currentUrl=url;
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
                if (OnlineNavigation.allows(request.getUrl().toString())) return null;
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onReceivedHttpError(WebView view,WebResourceRequest request,WebResourceResponse response) {
                int code=response.getStatusCode();
                if (request.isForMainFrame() && (code==429 || code>=500)) {
                    note.setText(code==429 ? "サーバーが接続を制限しています（HTTP 429）。時間をおいて再接続してください。" : "サーバーに接続できませんでした（HTTP "+code+"）。時間をおいて再接続してください。");
                    error.setVisibility(View.VISIBLE);progress.setVisibility(View.GONE);
                }
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest request,WebResourceError failure) {
                if (request.isForMainFrame()) {error.setVisibility(View.VISIBLE);progress.setVisibility(View.GONE);}
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view,int value) {progress.setProgress(value);progress.setVisibility(value>=100?View.GONE:View.VISIBLE);}
            @Override public boolean onJsAlert(WebView view,String url,String message,JsResult result) {
                new AlertDialog.Builder(OnlineActivity.this).setMessage(message).setPositiveButton("閉じる",(d,w)->result.confirm()).setOnCancelListener(d->result.cancel()).show();return true;
            }
            @Override public boolean onJsConfirm(WebView view,String url,String message,JsResult result) {
                new AlertDialog.Builder(OnlineActivity.this).setMessage(message).setPositiveButton("はい",(d,w)->result.confirm()).setNegativeButton("キャンセル",(d,w)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;
            }
        });
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((view,insets)->{int l,t,r,b;if(Build.VERSION.SDK_INT>=30){Insets safe=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());l=safe.left;t=safe.top;r=safe.right;b=safe.bottom;}else{l=insets.getSystemWindowInsetLeft();t=insets.getSystemWindowInsetTop();r=insets.getSystemWindowInsetRight();b=insets.getSystemWindowInsetBottom();}view.setPadding(l,t,r,b);return insets;});
        setContentView(root);root.requestApplyInsets();load(currentUrl);
    }
    private void load(String url) {error.setVisibility(View.GONE);web.loadUrl(OnlineNavigation.allows(url)?url:OnlineNavigation.DEFAULT_URL);}
    @Override protected void onSaveInstanceState(Bundle state) {state.putString("onlineUrl",currentUrl);super.onSaveInstanceState(state);}
    @Override public void onBackPressed() {if(web.canGoBack())web.goBack();else finish();}
    @Override protected void onPause() {web.onPause();CookieManager.getInstance().flush();super.onPause();}
    @Override protected void onResume() {super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy() {if(web!=null){web.stopLoading();web.destroy();}super.onDestroy();}
}
