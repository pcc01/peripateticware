// src/components/PeriChatSheet.tsx
// Peri AI chat — bottom sheet, prefilled with activity context
// M-8: ChatBubble + CrowAvatar → POST /api/v1/inference/chat

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, StyleSheet, TouchableOpacity,
  FlatList, ActivityIndicator, Keyboard, Platform, Modal,
} from 'react-native';
import { Theme } from '@/src/theme/tokens';
import CrowAvatar from '@/src/components/CrowAvatar';
import { chatWithPeri, ChatMessage } from '@/src/api/inference';
import { Capture } from '@/src/api/captures';
import { queueCapture, updateQueuedCaptureUri } from '@/src/db/offlineQueue';
import { getLocalArrivedIds } from '@/src/db/wayfindingStore';
import { isHuntComplete } from '@/src/lib/wayfindingProgress';
import { useTranslation } from 'react-i18next';
import {
  createPeriEngineState, next as nextPeriTurn, resolvePeriScriptForBand, scriptForStop,
  PeriEngineState, PeriScript,
} from '@/src/lib/peri/engine';
import type { LocationWikiData, WayfindingDetail } from '@/src/api/activities';
import { useAuth } from '@/src/stores/AuthContext';

interface Props {
  visible: boolean;
  onClose: () => void;
  theme: Theme;
  // Sent to the backend so it can enforce the activity's
  // ai_interaction_mode server-side (a hidden button is a UI convenience,
  // not real enforcement -- see routes/inference.py's /chat).
  activityId?: string;
  activityTitle?: string;
  activitySubject?: string;
  currentPrompt?: string;
  sessionId?: string | null;
  // Same place-grounding source as the offline script (item 12) — passed
  // to the LIVE chat too, so both paths are grounded in the same facts.
  locationName?: string;
  locationWikiData?: LocationWikiData | null;
  // Teacher-approved Peri script for this activity (PERI_OFFLINE_SPEC_v2.md)
  // — only ever present when approved, per
  // routes/student_activities.py::_approved_peri_script(). Drives the
  // on-device dialogue engine fallback below; absent means "no script,"
  // not an error.
  periScript?: PeriScript | null;
  // Set when opened via WayfindingPanel's "Peri has a question" button for
  // a specific hunt stop (PERI_OFFLINE_SPEC_v2.md "Impact on wayfinding"
  // point 3) -- the engine runs that stop's own observe/classify/explain
  // mini-dialogue instead of the activity-level script. null/absent means
  // the ordinary activity-level chat, same as before this existed.
  waypointId?: string | null;
  // Only used to gate the ACTIVITY-level chat's connect/reflect questions
  // behind hunt completion (point 10: "connect and reflect questions
  // appear when the last required stop is reached") -- for a hunt, those
  // two are the only activity-level stages left (observe/classify/explain
  // moved to each stop), so without this gate the engine would jump
  // straight from orient to them the moment this chat opens, before any
  // stop was ever reached. Irrelevant for the per-stop chat (waypointId
  // set) or a non-hunt activity (wayfinding omitted/disabled).
  wayfinding?: WayfindingDetail | null;
  // backend/schemas/activities.py's AIInteractionModeEnum. 'curated_only'
  // skips the live /chat call entirely and goes straight to the engine —
  // matching what the hidden "Ask Peri" button already enforces server-side.
  aiInteractionMode?: 'ai_chat' | 'curated_only';
  // Fires when the transcript is (re-)saved to the local capture queue —
  // same contract as CaptureSheet.tsx's onCaptured, so the activity screen
  // can track/link it alongside every other evidence type. Called with the
  // SAME capture id across repeated saves within one still-unsynced
  // session (see saveTranscript below) — the parent should upsert by id,
  // not blindly append.
  onCaptured?: (c: Capture) => void;
}

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function PeriChatSheet({
  visible, onClose, theme,
  activityId, activityTitle, activitySubject, currentPrompt, sessionId,
  periScript, waypointId, wayfinding, aiInteractionMode, locationName, locationWikiData,
  onCaptured,
}: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<FlatList>(null);

  // Defaults to true (unrestricted) for a non-hunt activity, or until the
  // local-mirror check below resolves -- never blocks connect/reflect for
  // anything but a hunt that's genuinely still in progress.
  const [huntComplete, setHuntComplete] = useState(true);

  // Manual keyboard tracking, not KeyboardAvoidingView — a real run showed
  // KeyboardAvoidingView's behavior="padding" not engaging at all inside
  // this Modal's presentationStyle="formSheet" on iOS: the input row and
  // send button were fully hidden behind the keyboard rather than pushed
  // above it (confirmed via screenshot — nothing rendered in the gap
  // between the message list and the keyboard's top edge at all, not even
  // partially). KeyboardAvoidingView measures the keyboard's intersection
  // with its own view's frame in the MAIN window, which a formSheet's
  // separate presented-view-controller geometry doesn't reliably match (the
  // same class of issue this file's own header comment already documents
  // for Android's Modal auto-resize). Reading the keyboard's reported
  // height directly from Keyboard's own events and applying it as the
  // input row's bottom margin sidesteps that frame-measurement mismatch
  // entirely — iOS only; Android still needs none of this per the header
  // comment (its Dialog window already resizes on its own).
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const showSub = Keyboard.addListener('keyboardWillShow', (e) => setKeyboardHeight(e.endCoordinates.height));
    const hideSub = Keyboard.addListener('keyboardWillHide', () => setKeyboardHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const waypoints = wayfinding?.waypoints ?? [];
    if (!wayfinding?.enabled || waypoints.length === 0) {
      setHuntComplete(true);
      return;
    }
    let cancelled = false;
    getLocalArrivedIds(activityId ?? '').then((arrivedIds) => {
      if (cancelled) return;
      setHuntComplete(isHuntComplete(waypoints, arrivedIds));
    });
    return () => { cancelled = true; };
  }, [visible, activityId, wayfinding]);

  // Resolved ONCE per script/band, not per turn — resolvePeriScriptForBand
  // is pure but there's no reason to redo its work on every keystroke.
  const resolvedScript = useMemo(
    () => resolvePeriScriptForBand(periScript ?? { v: 1, stages: {} }, user?.gradeBand),
    [periScript, user?.gradeBand]
  );

  // When opened for a specific hunt stop, run that stop's own mini-script
  // instead of the activity-level one (falls back to the activity-level
  // script if the stop has none generated -- e.g. past the per-hunt cap).
  const activeScript = useMemo(() => {
    if (waypointId) return scriptForStop(resolvedScript, waypointId) ?? resolvedScript;
    // General chat during an incomplete hunt (point 10): hide connect/
    // reflect -- the only activity-level stages a hunt script has besides
    // orient -- so the engine doesn't jump straight to them with nothing
    // in between to walk through.
    if (resolvedScript.stops && !huntComplete) {
      const { connect, reflect, ...rest } = resolvedScript.stages;
      return { ...resolvedScript, stages: rest };
    }
    return resolvedScript;
  }, [resolvedScript, waypointId, huntComplete]);
  const isStopChat = !!waypointId && activeScript !== resolvedScript;

  // On-device dialogue engine state for this chat session — in memory
  // only, never persisted (PERI_OFFLINE_SPEC_v2.md section C.1). Reset
  // whenever the underlying activity OR stop changes so a reopened sheet
  // for a different activity/stop doesn't carry over another one's
  // stage/progress.
  const engineStateRef = useRef<PeriEngineState | null>(null);
  // Shown once per sheet session, the first time a live /chat call fails and
  // this chat falls back to the on-device engine (PERI_OFFLINE_SPEC_v2.md
  // section C.2's dead-end fix, extended here): without this, a student who
  // loses signal mid-conversation gets a reply from a fundamentally
  // different system -- a rule-based question-sequencer with no memory of
  // what was just said, not a conversational AI -- with nothing explaining
  // why Peri suddenly seems to have ignored them.
  const offlineNoticeShownRef = useRef(false);
  useEffect(() => {
    engineStateRef.current = null;
    offlineNoticeShownRef.current = false;
  }, [activityId, waypointId]);

  /** Advance the offline engine by one turn and return Peri's reply. Safe
   * to call even with no script — the engine itself handles that case
   * without crashing (engine.ts's empty/missing-stage tests). */
  const engineReply = (studentText: string): string => {
    if (!engineStateRef.current) {
      if (isStopChat) {
        // A stop-chat has no prior on-screen question to dedupe against —
        // it starts fresh at observe (point 1: orient doesn't apply per stop).
        engineStateRef.current = createPeriEngineState('observe');
      } else {
        // The activity screen's static Inquiry prompt already showed the
        // orient stage's first question (and its follow-up, if any) BEFORE
        // the student ever opened this chat (periOpeningPrompt() in
        // engine.ts). Pre-mark those same ids as asked so the chat's first
        // reply doesn't repeat a question the student already saw on screen.
        const alreadyShown = (resolvedScript.stages?.orient ?? []).slice(0, 2).map((q) => q.id);
        engineStateRef.current = { ...createPeriEngineState(), askedIds: alreadyShown };
      }
    }
    const result = nextPeriTurn(activeScript, engineStateRef.current, studentText);
    engineStateRef.current = result.state;
    return result.periText;
  };

  useEffect(() => {
    if (visible && messages.length === 0) {
      const greeting = t('perichat.greeting', "I'm Peri. Ask me anything about the activity or what you're observing.");
      setMessages([{ id: 'greeting', role: 'assistant', content: greeting }]);
    }
  }, [visible]);

  // Persisting the conversation (2026-09-14): this used to be pure
  // ephemeral React state -- discarded the moment the activity screen
  // unmounted, with no way for the student to revisit it or the teacher to
  // see it, and no documented privacy/compliance reason for that, just an
  // oversight given how much of the rest of a Peri chat IS part of the
  // learning. Saved the same way a text note is (plain-text file, this
  // capture type), reusing the existing local-first queue/sync/link
  // machinery rather than inventing a new storage path.
  //
  // `queuedCaptureIdRef` tracks the local queue row across repeated saves
  // *within one still-unsynced session* so re-opening "Ask Peri" during the
  // same activity visit amends the SAME capture (via
  // updateQueuedCaptureUri) instead of creating a new one each time --
  // functionally "one evolving conversation," the way a git branch gets
  // amended rather than piling up near-duplicate commits. If that row was
  // already uploaded and removed from the local queue since the last save
  // (updateQueuedCaptureUri returns false), every OTHER capture type in
  // this app treats an uploaded capture as immutable evidence too -- no
  // endpoint anywhere mutates one after the fact -- so this becomes a
  // fresh checkpoint capture instead, not a patch to the synced one.
  const queuedCaptureIdRef = useRef<string | null>(null);

  const saveTranscript = async () => {
    const realMessages = messages.filter((m) => m.id !== 'greeting');
    if (realMessages.length === 0) return; // nothing exchanged -- don't save a greeting-only "conversation"

    const transcript = realMessages
      .map((m) => `${m.role === 'user' ? t('perichat.transcriptStudentLabel', 'Student') : t('perichat.transcriptPeriLabel', 'Peri')}: ${m.content}`)
      .join('\n\n');
    const uri = `data:text/plain;base64,${btoa(transcript)}`;

    if (queuedCaptureIdRef.current) {
      const amended = await updateQueuedCaptureUri(queuedCaptureIdRef.current, uri);
      if (amended) {
        onCaptured?.({
          id: queuedCaptureIdRef.current,
          capture_type: 'peri_chat',
          created_at: new Date().toISOString(),
          local_text: transcript,
        });
        return;
      }
      // Already synced and removed from the local queue since the last
      // save -- fall through to queue a fresh checkpoint below.
    }

    const queueId = await queueCapture({
      local_uri: uri,
      capture_type: 'peri_chat',
      session_id: sessionId ?? undefined,
      activity_id: activityId,
    });
    queuedCaptureIdRef.current = queueId;
    onCaptured?.({
      id: queueId,
      capture_type: 'peri_chat',
      created_at: new Date().toISOString(),
      local_text: transcript,
    });
  };

  const handleClose = () => {
    saveTranscript().catch(() => {
      // Best-effort, same spirit as every other capture path in this app —
      // the conversation itself isn't lost (it's still on-screen if the
      // student reopens the sheet before navigating away), just not yet
      // checkpointed to the queue this one time.
    });
    onClose();
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput('');

    const userMsg: DisplayMessage = { id: Date.now().toString(), role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    // curated_only skips the live call entirely — matches what the hidden
    // "Ask Peri" button already enforces server-side (routes/inference.py's
    // /chat), so this is just not pretending a call will ever succeed.
    const skipLiveCall = aiInteractionMode === 'curated_only';

    try {
      let replyText: string;
      if (skipLiveCall) {
        replyText = engineReply(text);
      } else {
        try {
          const history: ChatMessage[] = messages
            .filter((m) => m.id !== 'greeting')
            .map((m) => ({ role: m.role, content: m.content }));
          const res = await chatWithPeri({
            message: text,
            history,
            activityId,
            activityTitle,
            activitySubject,
            currentPrompt,
            locationName,
            locationDescription: locationWikiData?.description,
            locationAiGenerated: locationWikiData?.aiGenerated,
          });
          replyText = res.response;
        } catch {
          // No network and no @react-native-community/netinfo dependency to
          // check beforehand — a failed request IS "offline" for this
          // purpose (PERI_OFFLINE_SPEC_v2.md section C.2). Fall back to the
          // engine instead of the old dead-end "couldn't connect" message.
          if (!offlineNoticeShownRef.current) {
            offlineNoticeShownRef.current = true;
            setMessages((prev) => [...prev, {
              id: `offline-notice-${Date.now()}`,
              role: 'assistant',
              content: t(
                'perichat.offlineNotice',
                "Looks like we lost connection — I'll keep going with what I can ask offline."
              ),
            }]);
          }
          replyText = engineReply(text);
        }
      }

      const assistantMsg: DisplayMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: replyText,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } finally {
      setLoading(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  // formSheet, not pageSheet — a real CI run's hierarchy dump showed
  // peri-chat-input/peri-chat-send sitting at y=578-618 out of ~852pt
  // screen height with the keyboard up: behind the keyboard, not above it.
  // That fix addressed iOS (presentationStyle is an iOS-only Modal concept
  // — Android ignores it entirely); Android had a SEPARATE, since-confirmed
  // bug of its own (2026-09-14, real device report: "the keyboard covers
  // what you're typing"), root-caused by reading React Native's own Android
  // source rather than guessing: RN's <Modal> renders to its own Android
  // Dialog, and ReactModalHostView.kt UNCONDITIONALLY calls
  // `window.setSoftInputMode(SOFT_INPUT_ADJUST_RESIZE)` on that dialog's
  // window — i.e. the native window already resizes itself for the
  // keyboard, regardless of the host Activity's own manifest
  // windowSoftInputMode. Layering behavior="height" KeyboardAvoidingView on
  // top of that made this view ALSO manually shrink by the keyboard's
  // height, double-compensating and pushing the input row down behind the
  // now-doubly-shrunk visible area instead of just above the keyboard.
  // Fix: no KeyboardAvoidingView adjustment at all on Android inside a
  // Modal — the native resize already does the job alone. Matches
  // ReflectPhase's existing comment in app/activity/[id].tsx making the
  // identical point for a non-Modal screen (there, the same native resize
  // comes from MainActivity's manifest windowSoftInputMode="adjustResize"
  // directly rather than RN's Modal code, but the conclusion — Android
  // needs no JS-side keyboard-avoiding behavior here — is the same).
  //
  // formSheet fixed the pageSheet-era bug this comment used to describe,
  // but a later run found KeyboardAvoidingView itself not engaging at all
  // inside this Modal on iOS — see the keyboardHeight state/effect above
  // for why and the manual margin applied to inputRow below instead.
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="formSheet" onRequestClose={handleClose}>
      <View
        testID="peri-chat-sheet"
        style={[styles.root, { backgroundColor: theme.bg }]}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <CrowAvatar theme={theme} size={32} />
          <Text style={[styles.headerTitle, { fontFamily: theme.fontHead, color: theme.text }]}>{t('perichat.title', 'Ask Peri')}</Text>
          <TouchableOpacity
            testID="peri-chat-close"
            onPress={handleClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('perichat.closeChat', 'Close chat')}
          >
            <Text style={[styles.closeBtn, { color: theme.textMuted }]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Messages */}
        {/* BUG FIX (2026-09-14, real iOS report: "Peri discussion hides the
            text entry box"): this FlatList had no `style` prop, only
            `contentContainerStyle` (which only sizes its own scrollable
            content, not the FlatList's own box). Without flex:1 here, this
            list doesn't shrink to make room when the input row below it
            gains its own keyboardHeight bottom margin (see that state/
            effect above) -- the input row gets pushed off the bottom of
            the screen instead. CaptureSheet.tsx's equivalent Note-mode TextInput
            works today because it's already wrapped in an explicitly
            flex:1 container; this list needed the same. */}
        <FlatList
          ref={listRef}
          style={styles.messageListContainer}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.messageList}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => (
            <View style={[
              styles.bubble,
              item.role === 'user'
                ? [styles.userBubble, { backgroundColor: theme.accent, borderRadius: theme.radius }]
                : [styles.periBubble, { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: theme.radius }],
            ]}>
              {item.role === 'assistant' && (
                <CrowAvatar theme={theme} size={20} />
              )}
              <Text style={[
                styles.bubbleText,
                { fontFamily: theme.fontBody, color: item.role === 'user' ? theme.accentText : theme.text },
              ]}>
                {item.content}
              </Text>
            </View>
          )}
        />

        {loading && (
          <View style={styles.typingRow}>
            <CrowAvatar theme={theme} size={20} />
            <ActivityIndicator color={theme.accent} size="small" />
          </View>
        )}

        {/* Input */}
        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.surface, marginBottom: keyboardHeight }]}>
          <TextInput
            testID="peri-chat-input"
            style={[styles.input, {
              backgroundColor: theme.surfaceAlt,
              borderColor: theme.border,
              color: theme.text,
              fontFamily: theme.fontBody,
              borderRadius: theme.radiusFull,
            }]}
            value={input}
            onChangeText={setInput}
            placeholder={t('perichat.inputPlaceholder', 'Ask a question…')}
            placeholderTextColor={theme.textFaint}
            onSubmitEditing={send}
            returnKeyType="send"
          />
          <TouchableOpacity
            testID="peri-chat-send"
            onPress={send}
            disabled={!input.trim() || loading}
            style={[styles.sendBtn, { backgroundColor: input.trim() ? theme.accent : theme.border, borderRadius: theme.radiusFull }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('perichat.sendMessage', 'Send message')}
            accessibilityState={{ disabled: !input.trim() || loading }}
          >
            <Text style={styles.sendIcon}>↑</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root:        { flex: 1 },
  header:      { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 10, borderBottomWidth: 1 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700' },
  closeBtn:    { fontSize: 18, padding: 4 },
  messageListContainer: { flex: 1 },
  messageList: { padding: 16, gap: 10 },
  bubble:      { maxWidth: '85%', padding: 12, gap: 6 },
  userBubble:  { alignSelf: 'flex-end', flexDirection: 'row' },
  periBubble:  { alignSelf: 'flex-start', flexDirection: 'row', borderWidth: 1 },
  bubbleText:  { fontSize: 15, lineHeight: 22, flex: 1 },
  typingRow:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
  inputRow:    { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8, borderTopWidth: 1 },
  input:       { flex: 1, height: 40, paddingHorizontal: 14, borderWidth: 1, fontSize: 15 },
  sendBtn:     { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  sendIcon:    { fontSize: 18, color: 'white', fontWeight: '700' },
});
