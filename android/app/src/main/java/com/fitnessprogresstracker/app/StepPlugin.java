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
import java.util.Iterator;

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
        boolean enabled = StepService.prefs(getContext()).getBoolean("enabled", false);
        if (enabled && permission && StepService.supported(getContext()) && !StepService.running()) {
            StepService.start(getContext());
        }
        call.resolve(new JSObject().put("supported", StepService.supported(getContext()))
            .put("enabled", enabled)
            .put("permission", permission).put("notifications", Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED)
            .put("days", days));
    }

    @PluginMethod public void enableNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationPermission"); return;
        }
        call.resolve(new JSObject().put("granted", true));
    }

    @PermissionCallback private void notificationPermission(PluginCall call) {
        if (call != null) call.resolve(new JSObject().put("granted", getPermissionState("notifications") == PermissionState.GRANTED));
    }

    @PluginMethod public void setGoals(PluginCall call) {
        JSObject goals = call.getObject("goals"), manual = call.getObject("manual");
        if (goals == null) goals = new JSObject();
        if (manual == null) manual = new JSObject();
        android.content.SharedPreferences prefs = StepService.prefs(getContext());
        android.content.SharedPreferences.Editor editor = prefs.edit();
        for (String key : prefs.getAll().keySet()) if (key.startsWith("goal-") || key.startsWith("manual-")) editor.remove(key);
        for (Iterator<String> keys = goals.keys(); keys.hasNext();) {
            String date = keys.next(); long value = goals.optLong(date, -1);
            if (value > 0) editor.putLong("goal-" + date, value);
        }
        for (Iterator<String> keys = manual.keys(); keys.hasNext();) {
            String date = keys.next();
            if (manual.optBoolean(date)) editor.putBoolean("manual-" + date, true);
        }
        editor.apply();
        String today = StepService.today();
        StepService.notifyIfReached(getContext(), today, prefs.getLong("day-" + today, 0), false);
        call.resolve();
    }

    @PluginMethod public void notifyGoal(PluginCall call) {
        String date = call.getString("date");
        if (date == null) { call.reject("A date is required."); return; }
        long goal = call.getInt("goal", 0);
        if (goal > 0) StepService.prefs(getContext()).edit().putLong("goal-" + date, goal).apply();
        if (call.getBoolean("manual", false)) StepService.prefs(getContext()).edit().putBoolean("manual-" + date, true).apply();
        boolean notified = StepService.notifyIfReached(getContext(), date, call.getInt("steps", 0), true);
        call.resolve(new JSObject().put("notified", notified));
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
