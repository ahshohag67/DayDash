package com.ahshohag.daydash;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.os.PowerManager;
import android.provider.Settings;
import org.json.JSONObject;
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

    private final ActivityResultLauncher<String> notifPermLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                if (granted) Reminders.armAll(this);
            });

    private String pendingRoute = "";

    private void readRoute(Intent i) {
        if (i != null && i.hasExtra("route")) { pendingRoute = i.getStringExtra("route"); i.removeExtra("route"); }
    }

    private void applyRoute() {
        if (pendingRoute == null || pendingRoute.isEmpty() || webView == null) return;
        final String r = pendingRoute.replaceAll("[^a-z]", "");
        pendingRoute = "";
        if (!r.isEmpty()) webView.evaluateJavascript("location.hash='#" + r + "';", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        readRoute(intent);
        applyRoute();
    }

    @Override
    protected void onResume() {
        super.onResume();
        Reminders.appVisible = true;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.cancelAll();               // opening the app clears shown reminders
    }

    @Override
    protected void onPause() {
        Reminders.appVisible = false;
        super.onPause();
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        readRoute(getIntent());
        Reminders.ensureChannel(this);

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
                applyRoute();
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
        public void setReminders(String json) {
            Reminders.setList(getApplicationContext(), json);
        }

        @JavascriptInterface
        public String takeFired() {
            return Reminders.takeFired(getApplicationContext());
        }

        @JavascriptInterface
        public String status() {
            try {
                boolean notif = Build.VERSION.SDK_INT < 33
                        || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null && !nm.areNotificationsEnabled()) notif = false;
                JSONObject o = new JSONObject();
                o.put("notif", notif);
                o.put("exact", Reminders.canExact(getApplicationContext()));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public void requestPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
                } else {
                    // already allowed, or blocked in system settings: open this app's notification settings
                    Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                }
            });
        }

        @JavascriptInterface
        public void testNotification(String title, String body) {
            Reminders.show(getApplicationContext(), "test", title, body, "");
        }

        @JavascriptInterface
        public void openBatterySettings() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                } catch (Exception e) {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                }
            });
        }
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
