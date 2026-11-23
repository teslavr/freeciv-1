package org.freeciv.android;

import android.app.Activity;
import android.content.MutableContextWrapper;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.os.Bundle;
import android.system.ErrnoException;
import android.system.Os;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Shows the phone interface in a WebView and runs the Freeciv client beside it. */
public class FreecivActivity extends Activity {
    private static final String TAG = "Freeciv";
    private static final int CLIENT_STACK = 16 * 1024 * 1024;
    // Android can still recreate the activity, for a change the manifest does not list or
    // after destroying it in the background. The page and the client hold the running game
    // and client_main can only run once per process, so both outlive the activity.
    private static WebView web;
    private static boolean clientStarted;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pickOrientation();
        if (web == null) {
            web = createWebView();
        } else {
            ((MutableContextWrapper) web.getContext()).setBaseContext(this);
        }
        setContentView(web);
        if (!clientStarted) {
            clientStarted = true;
            startClient();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // A foldable changes between the two when it opens
        pickOrientation();
    }

    /** Phones stay upright, tablets follow the way they are held. */
    private void pickOrientation() {
        boolean tablet = getResources().getConfiguration().smallestScreenWidthDp >= 600;
        setRequestedOrientation(tablet ? ActivityInfo.SCREEN_ORIENTATION_USER : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
    }

    @Override
    protected void onDestroy() {
        ((ViewGroup) web.getParent()).removeView(web);
        ((MutableContextWrapper) web.getContext()).setBaseContext(getApplicationContext());
        super.onDestroy();
    }

    private WebView createWebView() {
        WebView web = new WebView(new MutableContextWrapper(this));
        WebView.setWebContentsDebuggingEnabled(true);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // Nation flags are read from the unpacked game data.
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        web.setBackgroundColor(0xFF16242E);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "FreecivBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        Native.onReady = FreecivActivity::pump;
        web.loadUrl("file:///android_asset/ui/index.html");
        return web;
    }

    private void startClient() {
        Thread client = new Thread(null, () -> {
            try {
                File dataDir = unpackData();
                setUpEnvironment(dataDir);
                Native.run(new File(getFilesDir(), "client.log").getPath());
            } catch (IOException | ErrnoException e) {
                Log.e(TAG, "Could not start the game", e);
            }
        }, "freeciv-client", CLIENT_STACK);
        client.start();
    }

    private static void pump() {
        web.post(() -> web.evaluateJavascript("window.FCpump&&FCpump()", null));
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.FCback?FCback():false", result -> {
            if (!"true".equals(result)) {
                moveTaskToBack(true);
            }
        });
    }

    /** Called from the page. */
    private static final class Bridge {
        @JavascriptInterface
        public void send(String line) {
            Native.send(line.getBytes(StandardCharsets.UTF_8));
        }

        @JavascriptInterface
        public String take() {
            return Native.take();
        }
    }

    private void setUpEnvironment(File dataDir) throws ErrnoException {
        File home = getFilesDir();
        String nativeDir = getApplicationInfo().nativeLibraryDir;
        Os.setenv("HOME", home.getPath(), true);
        Os.setenv("USER", "player", true);
        Os.setenv("TMPDIR", getCacheDir().getPath(), true);
        Os.setenv("FREECIV_DATA_PATH", dataDir.getPath(), true);
        Os.setenv("FREECIV_SERVER_BIN", nativeDir + "/libfreeciv-server.so", true);
        Os.setenv("LANG", "ru_RU.UTF-8", true);
        Os.setenv("LANGUAGE", "ru", true);
    }

    /** Unpacks fcdata.zip once per app version. */
    private File unpackData() throws IOException {
        File root = new File(getFilesDir(), "fcdata");
        File dataDir = new File(root, "freeciv");
        File marker = new File(root, ".version");
        long version = appVersion();

        if (marker.exists() && marker.lastModified() == version) {
            return dataDir;
        }

        deleteRecursively(root);
        long start = System.currentTimeMillis();
        try (InputStream raw = getAssets().open("fcdata.zip");
             ZipInputStream zip = new ZipInputStream(new BufferedInputStream(raw))) {
            byte[] buffer = new byte[64 * 1024];
            ZipEntry entry;
            String rootPath = root.getCanonicalPath() + File.separator;
            while ((entry = zip.getNextEntry()) != null) {
                File target = new File(root, entry.getName());
                if (!target.getCanonicalPath().startsWith(rootPath)) {
                    throw new IOException("Bad entry in data archive: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    target.mkdirs();
                    continue;
                }
                target.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(target)) {
                    int read;
                    while ((read = zip.read(buffer)) > 0) {
                        out.write(buffer, 0, read);
                    }
                }
            }
        }
        marker.createNewFile();
        marker.setLastModified(version);
        Log.i(TAG, "Unpacked data in " + (System.currentTimeMillis() - start) + " ms");
        return dataDir;
    }

    private long appVersion() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.lastUpdateTime;
        } catch (Exception e) {
            return 1;
        }
    }

    private static void deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        file.delete();
    }
}
