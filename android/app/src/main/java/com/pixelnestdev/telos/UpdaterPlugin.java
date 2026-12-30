package com.pixelnestdev.telos;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Downloads a new APK, and opens Android's installer when asked. Android always asks the person to confirm. */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://github.com/")) {
            call.reject("Unknown download address");
            return;
        }
        keepScreenOn(true);
        new Thread(() -> {
            try {
                File file = apk();
                HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                if (conn.getResponseCode() != 200) throw new Exception("Download failed");
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                    byte[] buf = new byte[65536];
                    long total = conn.getContentLength();
                    long done = 0;
                    int shown = -1;
                    for (int n; (n = in.read(buf)) != -1; ) {
                        out.write(buf, 0, n);
                        done += n;
                        int percent = total > 0 ? (int) (done * 100 / total) : -1;
                        if (percent > shown) {
                            shown = percent;
                            notifyListeners("progress", new JSObject().put("percent", percent));
                        }
                    }
                    if (total > 0 && done != total) throw new Exception("Download cut short");
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not download the update");
            } finally {
                keepScreenOn(false);
            }
        }).start();
    }

    @PluginMethod
    public void openInstaller(PluginCall call) {
        try {
            if (!apk().exists()) throw new Exception("Nothing downloaded");
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk());
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the installer");
        }
    }

    private File apk() {
        return new File(getContext().getCacheDir(), "telos-update.apk");
    }

    private void keepScreenOn(boolean on) {
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }
}
