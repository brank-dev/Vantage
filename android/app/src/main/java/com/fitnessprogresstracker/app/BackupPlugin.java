package com.fitnessprogresstracker.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "VantageBackup")
public class BackupPlugin extends Plugin {
    private static final String CACHE_PREFIX = "vantage-export-";
    private static final String PREFS = "vantage-backup";
    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, 0); }

    @PluginMethod
    public void autoStatus(PluginCall call) {
        String uri = prefs().getString("uri", null);
        call.resolve(new JSObject().put("supported", true).put("configured", uri != null).put("name", prefs().getString("name", "vantage-backup.json")));
    }

    @PluginMethod
    public void autoChoose(PluginCall call) {
        String filename = call.getString("filename", "vantage-backup.json");
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "autoChooseResult");
    }

    @ActivityCallback
    private void autoChooseResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        Uri uri = result.getData().getData();
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            getContext().getContentResolver().takePersistableUriPermission(uri, flags);
            String name = "vantage-backup.json";
            try (android.database.Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
            }
            prefs().edit().putString("uri", uri.toString()).putString("name", name).apply();
            call.resolve(new JSObject().put("cancelled", false).put("name", name));
        } catch (Exception error) {
            call.reject("Could not remember this backup file.", error);
        } finally { getBridge().releaseCall(call); }
    }

    @PluginMethod
    public void autoWrite(PluginCall call) {
        String content = call.getString("content"), uri = prefs().getString("uri", null);
        if (uri == null || content == null) { call.reject("Choose a backup file first."); return; }
        try (OutputStream output = getContext().getContentResolver().openOutputStream(Uri.parse(uri), "wt")) {
            if (output == null) throw new IOException("The selected backup file cannot be written.");
            output.write(content.getBytes(StandardCharsets.UTF_8));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not replace the automatic backup. Choose the file again if it was moved or permission was removed.", error);
        }
    }

    @PluginMethod
    public void autoDisable(PluginCall call) {
        String uri = prefs().getString("uri", null);
        if (uri != null) {
            try { getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(uri),
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
            catch (SecurityException ignored) { /* The provider may already have revoked it. */ }
        }
        prefs().edit().clear().apply();
        call.resolve();
    }

    @PluginMethod
    public void save(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content");
        if (filename == null || content == null) {
            call.reject("A backup filename and content are required.");
            return;
        }
        File file = null;
        try {
            file = File.createTempFile(CACHE_PREFIX, ".json", getContext().getCacheDir());
            try (OutputStream output = new FileOutputStream(file)) {
                output.write(content.getBytes(StandardCharsets.UTF_8));
            }
            // Keep the large backup out of the activity's saved instance state.
            call.getData().remove("content");
            call.getData().put("cacheFile", file.getName());
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            startActivityForResult(call, intent, "saveResult");
        } catch (Exception error) {
            if (file != null) file.delete();
            call.reject("Could not open the Android save dialog.", error);
        }
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String cacheName = call.getString("cacheFile");
        File file = cacheName != null ? new File(getContext().getCacheDir(), cacheName) : null;
        try {
            if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
                call.resolve(new JSObject().put("cancelled", true));
                return;
            }
            if (file == null) throw new IOException("The backup is no longer available.");
            Uri uri = result.getData().getData();
            try (InputStream input = new FileInputStream(file);
                 OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("The selected file cannot be written.");
                byte[] buffer = new byte[8192];
                int length;
                while ((length = input.read(buffer)) != -1) output.write(buffer, 0, length);
            }
            call.resolve(new JSObject().put("cancelled", false));
        } catch (Exception error) {
            call.reject("Could not write the backup to the selected file.", error);
        } finally {
            if (file != null) file.delete();
            getBridge().releaseCall(call);
        }
    }

    @Override
    protected Bundle saveInstanceState() {
        return new Bundle();
    }
}
