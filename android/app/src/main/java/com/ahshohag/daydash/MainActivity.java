package com.ahshohag.daydash;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private ValueCallback<Uri[]> fileUploadCallback;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileUploadCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Uri dataUri = result.getData().getData();
                    if (dataUri != null) {
                        results = new Uri[]{dataUri};
                    }
                }
                fileUploadCallback.onReceiveValue(results);
                fileUploadCallback = null;
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#f3e4cf"));
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Serve local assets via virtual HTTPS origin so localStorage & Web APIs run reliably offline
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.addJavascriptInterface(new NativeBridge(), "DayDashAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // Hook blob: anchor downloads so JSON backup & CSV exports save cleanly to Android Downloads
                String blobHookJs = "(function(){" +
                        "if(window.__ddBlobHooked) return; window.__ddBlobHooked = true;" +
                        "const origClick = HTMLAnchorElement.prototype.click;" +
                        "HTMLAnchorElement.prototype.click = function(){" +
                        "  if(this.href && this.href.startsWith('blob:')){" +
                        "    const fname = this.download || 'daydash-export.json';" +
                        "    fetch(this.href).then(r=>r.text()).then(txt=>{" +
                        "      if(window.DayDashAndroid) window.DayDashAndroid.saveFile(fname, txt);" +
                        "    });" +
                        "    return;" +
                        "  }" +
                        "  return origClick.apply(this, arguments);" +
                        "};" +
                        "})();";
                view.evaluateJavascript(blobHookJs, null);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (fileUploadCallback != null) {
                    fileUploadCallback.onReceiveValue(null);
                }
                fileUploadCallback = filePathCallback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                fileChooserLauncher.launch(Intent.createChooser(intent, "Select Backup File"));
                return true;
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });

        webView.loadUrl("https://appassets.androidplatform.net/assets/public/index.html");
    }

    private class NativeBridge {
        @JavascriptInterface
        public void saveFile(String fileName, String content) {
            try {
                String safe = (fileName == null || fileName.trim().isEmpty()) ? "daydash-export.json" : fileName.replaceAll("[\\\\/:*?\"<>|]", "_");
                byte[] data = content.getBytes(StandardCharsets.UTF_8);
                String lower = safe.toLowerCase();
                String mime = lower.endsWith(".csv") ? "text/csv"
                        : lower.endsWith(".json") ? "application/json"
                        : lower.endsWith(".md") ? "text/markdown" : "text/plain";

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    // Android 10+: scoped storage, write through MediaStore (no permission needed)
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new IOException("Could not create file");
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) throw new IOException("Could not open file");
                        os.write(data);
                    }
                } else {
                    // Android 7-9: direct write (WRITE_EXTERNAL_STORAGE is declared for these versions)
                    File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    if (!downloads.exists()) downloads.mkdirs();
                    try (OutputStream os = new FileOutputStream(new File(downloads, safe))) {
                        os.write(data);
                    }
                }
                final String shown = safe;
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Saved to Downloads/" + shown, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                final String msg = String.valueOf(e.getMessage());
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                        "Export failed: " + msg, Toast.LENGTH_LONG).show());
            }
        }
    }
}
