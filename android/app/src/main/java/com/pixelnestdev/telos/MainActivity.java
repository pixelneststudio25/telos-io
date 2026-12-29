package com.pixelnestdev.telos;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PowerPlugin.class);
        registerPlugin(UpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        // Stops Android drawing a focus rectangle around the whole app.
        if (android.os.Build.VERSION.SDK_INT >= 26) getBridge().getWebView().setDefaultFocusHighlightEnabled(false);
    }
}
