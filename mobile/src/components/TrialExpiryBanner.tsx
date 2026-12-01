// src/components/TrialExpiryBanner.tsx
// Mobile port of frontend/src/components/TrialExpiryBanner.tsx — same data
// source, same visibility rules, same per-day dismissal. Slim dismissible
// banner shown on the teacher/homeschool dashboard when the calling user's
// org is a few days from the end of its free trial (or already in the
// post-trial grace period).
//
// Mobile apps deliberately don't sell in-app: Apple's App Store Review
// Guideline 3.1.1 and Google Play's Payments policy both require using the
// platform's own in-app purchase system (StoreKit / Play Billing) for any
// purchase flow that happens inside the app — a third-party processor like
// Paddle can't sell a subscription from within a native app. This app's
// Paddle integration is web-only by design (see backend/routes/billing.py
// and SAAS_DESIGN.md); mobile only reads status via GET /billing/status
// and links out to the web for checkout/management, same as the web
// version drives traffic to Paddle checkout rather than selling in-app on
// its own dashboard pages.
//
// Only mounted on app/(tabs)/teacher-dashboard.tsx (TEACHER + HOMESCHOOL —
// see that screen's own header comment on why both roles land there) —
// deliberately never shown to STUDENT or PARENT accounts. Billing is the
// org-admin's concern, not a child's, and a subscription nag has no place
// in a kids' app surface regardless of role.
//
// openBrowserAsync (an in-app Safari View Controller / Chrome Custom Tab),
// not Linking.openURL — keeps the destination page visibly a separate,
// dismissible browser context rather than something that could read as an
// in-app purchase flow, and (unlike a bare WebView) still shows the real
// URL bar so it's unambiguous this is a web page, not part of the app.

import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Theme } from '@/src/theme/tokens';
import { fetchBillingStatus, BillingStatus } from '@/src/api/billing';

const SHOW_WITHIN_DAYS = 7;

function todayKey(): string {
  return `@ppw_trial_banner_dismissed_${new Date().toISOString().slice(0, 10)}`;
}

export default function TrialExpiryBanner({ theme }: { theme: Theme }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const dismissedToday = await AsyncStorage.getItem(todayKey());
        if (!cancelled && dismissedToday === '1') setDismissed(true);
      } catch {
        // best-effort — a storage hiccup just means it might show again today
      }
      try {
        const data = await fetchBillingStatus();
        if (!cancelled) setStatus(data);
      } catch {
        // silent — a billing hiccup must never block the dashboard, same as web
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (dismissed || !status) return null;

  const inGrace = status.grace_period;
  const daysLeftTrial = status.trial_active && typeof status.trial_days_left === 'number'
    ? status.trial_days_left
    : null;

  const showReminder = daysLeftTrial !== null && daysLeftTrial <= SHOW_WITHIN_DAYS;
  if (!inGrace && !showReminder) return null;

  const graceDays = typeof status.grace_days_left === 'number' ? status.grace_days_left : null;

  // Manual singular/plural ternaries, not i18next's {{count}} plural-key
  // suffix — matches frontend/src/components/TrialExpiryBanner.tsx and the
  // rest of this codebase's existing style (see e.g. settings.test.js's own
  // comments on every locale file being an untranslated English stub for
  // now; a real plural-key system has nothing to key off yet).
  const message = inGrace
    ? (graceDays !== null && graceDays > 0
        ? t('billing.graceWithDays', `Your free trial has ended. You have ${graceDays} day${graceDays === 1 ? '' : 's'} of grace access left — subscribe to keep your activities, reports and student accounts.`)
        : t('billing.graceExpired', 'Your free trial has ended. Subscribe now to keep your activities, reports and student accounts.'))
    : (daysLeftTrial === 0
        ? t('billing.trialEndsToday', 'Your free trial ends today. Subscribe to keep full access.')
        : t('billing.trialEndsInDays', `Your free trial ends in ${daysLeftTrial} day${daysLeftTrial === 1 ? '' : 's'}. Subscribe to keep full access.`));

  const openPlans = () => {
    WebBrowser.openBrowserAsync(status.manage_url ?? status.plans_url).catch(() => {});
  };

  const dismiss = () => {
    setDismissed(true);
    AsyncStorage.setItem(todayKey(), '1').catch(() => {});
  };

  // This theme system has one semantic warning color (warn/warnLight), not
  // a separate stronger "danger" tone — web's red-vs-amber grace/reminder
  // distinction has nothing to map to here, so both states share it.
  return (
    <View
      testID="trial-expiry-banner"
      accessibilityRole="alert"
      style={[styles.root, { backgroundColor: theme.warnLight, borderColor: theme.warn }]}
    >
      <Text style={[styles.message, { fontFamily: theme.fontBody, color: theme.text }]}>
        {message}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity
          testID="trial-banner-see-plans"
          onPress={openPlans}
          style={[styles.seePlansBtn, { backgroundColor: theme.warn, borderRadius: theme.radiusSm }]}
          accessibilityRole="button"
          accessibilityLabel={t('billing.seePlans', 'See plans')}
        >
          <Text style={[styles.seePlansLabel, { fontFamily: theme.fontBody }]}>
            {t('billing.seePlans', 'See plans')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="trial-banner-dismiss"
          onPress={dismiss}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('common.dismiss', 'Dismiss')}
        >
          <Text style={[styles.dismiss, { color: theme.text }]}>✕</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  message: { flex: 1, minWidth: 200, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seePlansBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  seePlansLabel: { color: '#fff', fontWeight: '700', fontSize: 13 },
  dismiss: { fontSize: 16, padding: 4 },
});
