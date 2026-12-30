package lc.gj.moodtracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HomeWidgetPlugin.class);
        registerPlugin(WearBridgePlugin.class);
        registerPlugin(RemindersPlugin.class);
        registerPlugin(PlayStorePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
