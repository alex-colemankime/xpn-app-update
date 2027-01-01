package org.xpn.wxpn;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins, before the bridge starts: Android Auto, the
        // home screen widget, Google Cast and the page's color around the page.
        registerPlugin(CarAudioPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(CastPlugin.class);
        registerPlugin(PageColorPlugin.class);
        super.onCreate(savedInstanceState);
        // Not when Android brings back a task it closed to save memory, from
        // Recents or with saved state: that hands over the widget's old
        // intent, whose key was already acted on, and would play or pause
        // again with no tap.
        Intent intent = getIntent();
        boolean fromHistory = intent != null
            && (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (savedInstanceState == null && !fromHistory) fromWidget(intent);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        fromWidget(intent);
    }

    // The widget's keys (WxpnWidget): play or pause, or a stream to play,
    // handed to the web app as the car's commands are (car.js), and kept
    // until it's listening.
    private void fromWidget(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (WxpnWidget.ACTION_TOGGLE.equals(action)) {
            CarBridge.INSTANCE.command("toggle", null);
        } else if (WxpnWidget.ACTION_PLAY.equals(action)) {
            // A stream's name in the widget's top row: that stream, playing.
            CarBridge.INSTANCE.command("play", intent.getStringExtra(WxpnWidget.EXTRA_STATION));
        } else {
            return;
        }
        // Once only: not again when the activity is recreated.
        intent.setAction(Intent.ACTION_MAIN);
    }
}
