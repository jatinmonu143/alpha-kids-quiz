package com.alphakidsquiz.mobile

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.alphakidsquiz.mobile/diagnostics")
            .setMethodCallHandler { call, result ->
                if (call.method != "previousExits") {
                    result.notImplemented()
                } else {
                    result.success(runCatching { previousExits() }.getOrDefault(emptyList()))
                }
            }
    }

    private fun previousExits(): List<String> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return emptyList()
        val prefs = getSharedPreferences("diagnostics", MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val since = prefs.getLong("checked", now)
        prefs.edit().putLong("checked", now).apply()
        val manager = getSystemService(ActivityManager::class.java)
        return manager.getHistoricalProcessExitReasons(packageName, 0, 12)
            .filter { it.timestamp > since && it.timestamp <= now }
            .mapNotNull {
                when (it.reason) {
                    ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE -> "native_crash"
                    ApplicationExitInfo.REASON_ANR -> "hang"
                    else -> null
                }
            }.distinct()
    }
}
