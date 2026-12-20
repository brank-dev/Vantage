package com.fitnessprogresstracker.app;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Map;

@CapacitorPlugin(name = "VantageSteps", permissions = {
    @Permission(strings = { "android.permission.ACTIVITY_RECOGNITION" }, alias = "activity"),
    @Permission(strings = { "android.permission.POST_NOTIFICATIONS" }, alias = "notifications")
})
public class StepPlugin extends Plugin {
    @PluginMethod public void status(PluginCall call) {
        JSObject days = new JSObject();
        for (Map.Entry<String, ?> entry : StepService.prefs(getContext()).getAll().entrySet()) {
            if (entry.getKey().startsWith("day-") && entry.getValue() instanceof Long)
                days.put(entry.getKey().substring(4), (Long) entry.getValue());
        }
        boolean permission = Build.VERSION.SDK_INT < 29 || getPermissionState("activity") == PermissionState.GRANTED;
        call.resolve(new JSObject().put("supported", StepService.supported(getContext()))
            .put("enabled", StepService.prefs(getContext()).getBoolean("enabled", false))
            .put("permission", permission).put("days", days));
    }

    @PluginMethod public void enable(PluginCall call) {
        if (!StepService.supported(getContext())) { call.reject("This device does not have a step counter sensor."); return; }
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("activity") != PermissionState.GRANTED) {
            requestPermissionForAlias("activity", call, "stepsPermission"); return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "stepsPermission"); return;
        }
        start(call);
    }

    @PermissionCallback private void stepsPermission(PluginCall call) {
        if (call == null) return;
        if (Build.VERSION.SDK_INT >= 29 && getPermissionState("activity") != PermissionState.GRANTED) {
            call.reject("Physical activity permission was not granted. Enable it in Android settings to track steps."); return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            if (call.getData().optBoolean("notificationRequested")) {
                call.reject("Allow notifications so Android can show that Vantage is tracking steps."); return;
            }
            call.getData().put("notificationRequested", true);
            requestPermissionForAlias("notifications", call, "stepsPermission"); return;
        }
        start(call);
    }

    private void start(PluginCall call) {
        try {
            StepService.prefs(getContext()).edit().putBoolean("enabled", true).apply();
            StepService.start(getContext());
            call.resolve(new JSObject().put("enabled", true));
        } catch (Exception error) { call.reject("Could not start step tracking.", error); }
    }

    @PluginMethod public void disable(PluginCall call) {
        StepService.prefs(getContext()).edit().putBoolean("enabled", false).apply();
        getContext().stopService(new Intent(getContext(), StepService.class));
        call.resolve(new JSObject().put("enabled", false));
    }
}
