package org.jobtimer.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;

/** Slim, full-width home-screen widget: current job + estimate, tap to edit, "+ Add" to add it to today. */
public class EstimatorWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews v = EstimatorStore.buildViews(context);
        for (int id : ids) manager.updateAppWidget(id, v);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle newOptions) {
        manager.updateAppWidget(id, EstimatorStore.buildViews(context));
    }
}
