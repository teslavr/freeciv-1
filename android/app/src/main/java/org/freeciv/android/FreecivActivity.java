package org.freeciv.android;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Bundle;
import android.os.Process;
import android.os.SystemClock;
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
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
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
    // The interface languages; Russian is the source of the page, English the source of Freeciv
    private static final List<String> LANGS = Arrays.asList("ru", "en", "de", "fr", "es", "pt", "it", "pl", "uk", "tr", "id", "ja", "ko", "zh");
    private static final String PREFS = "settings";
    private static final String PREF_LANG = "lang";
    // Chosen once per process: the page and the client cannot change language while they run
    private static String lang;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pickOrientation();
        if (lang == null) {
            lang = pickLang(this);
        }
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
        web.addJavascriptInterface(new Bridge(getApplicationContext()), "FreecivBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        Native.onReady = FreecivActivity::pump;
        web.loadUrl("file:///android_asset/ui/index.html?lang=" + lang);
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

    /** The stored choice, or else the system language when the game speaks it, or else English. */
    private static String pickLang(Context context) {
        String stored = context.getSharedPreferences(PREFS, MODE_PRIVATE).getString(PREF_LANG, null);
        if (stored != null && LANGS.contains(stored)) {
            return stored;
        }
        return systemLang(context.getResources().getConfiguration().getLocales().get(0));
    }

    private static String systemLang(Locale locale) {
        if (locale == null) {
            return "en";
        }
        String code = locale.getLanguage();
        // Android still reports Indonesian by its old code
        if ("in".equals(code)) {
            return "id";
        }
        if ("zh".equals(code)) {
            // Only Simplified Chinese: zh-Hans, zh-CN or zh-SG, or Chinese with no region at all
            String script = locale.getScript(), country = locale.getCountry();
            if ("Hans".equals(script)) {
                return "zh";
            }
            if (script.isEmpty() && (country.isEmpty() || "CN".equals(country) || "SG".equals(country))) {
                return "zh";
            }
            return "en";
        }
        // Portuguese is always Brazilian here
        return LANGS.contains(code) ? code : "en";
    }

    /** What Freeciv's gettext needs for a language: LANGUAGE and the locale for LANG. */
    private static String[] freecivLocale(String code) {
        switch (code) {
            case "ru": return new String[] {"ru", "ru_RU"};
            case "de": return new String[] {"de", "de_DE"};
            case "fr": return new String[] {"fr", "fr_FR"};
            case "es": return new String[] {"es", "es_ES"};
            case "pt": return new String[] {"pt_BR", "pt_BR"};
            case "it": return new String[] {"it", "it_IT"};
            case "pl": return new String[] {"pl", "pl_PL"};
            case "uk": return new String[] {"uk", "uk_UA"};
            case "tr": return new String[] {"tr", "tr_TR"};
            case "id": return new String[] {"id", "id_ID"};
            case "ja": return new String[] {"ja", "ja_JP"};
            case "ko": return new String[] {"ko", "ko_KR"};
            case "zh": return new String[] {"zh_CN", "zh_CN"};
            // Freeciv's own strings are English, so English needs no catalog
            default: return new String[] {"en", "en_US"};
        }
    }

    /** Called from the page. */
    private static final class Bridge {
        private final Context app;

        Bridge(Context app) {
            this.app = app;
        }

        @JavascriptInterface
        public void send(String line) {
            Native.send(line.getBytes(StandardCharsets.UTF_8));
        }

        @JavascriptInterface
        public String take() {
            return Native.take();
        }

        @JavascriptInterface
        public String lang() {
            return lang;
        }

        /** Platform, version and origin, for the anonymous statistics (design/stats.js). */
        @JavascriptInterface
        public String app() {
            try {
                return "android|" + app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionName + "|apk";
            } catch (PackageManager.NameNotFoundException e) {
                return "android|0|apk";
            }
        }

        /** Stores the language and starts the app again: the client can run only once per process. */
        @JavascriptInterface
        public void setLang(String code) {
            if (code == null || !LANGS.contains(code)) {
                Log.w(TAG, "Unknown language " + code);
                return;
            }
            SharedPreferences prefs = app.getSharedPreferences(PREFS, MODE_PRIVATE);
            prefs.edit().putString(PREF_LANG, code).commit();
            if (code.equals(lang)) {
                return;
            }
            ComponentName main = new ComponentName(app, FreecivActivity.class);
            // A fallback in case the system does not bring the task back by itself after the process ends
            Intent later = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setComponent(main)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pending = PendingIntent.getActivity(app, 1, later,
                    PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            AlarmManager alarms = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (alarms != null) {
                alarms.set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + 500, pending);
            }
            // The task starts over with a new activity, which the system launches in a new process
            app.startActivity(Intent.makeRestartActivityTask(main));
            Process.killProcess(Process.myPid());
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
        String[] locale = freecivLocale(lang);
        Os.setenv("LANGUAGE", locale[0], true);
        Os.setenv("LANG", locale[1] + ".UTF-8", true);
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
