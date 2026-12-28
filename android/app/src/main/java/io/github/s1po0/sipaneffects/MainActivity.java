package io.github.s1po0.sipaneffects;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(McpServerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
