import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Alignment,
  DataBindMode,
  Fit,
  RiveView,
  useRive,
  useRiveBoolean,
  useRiveFile,
  useRiveNumber,
  useRiveTrigger,
  useViewModelInstance,
} from '@rive-app/react-native';

/** >1 memperbesar / zoom tampilan Rive di dalam stage (stage pakai overflow hidden). */
const RIVE_VIEW_SCALE = 1.18;

/** Nama artboard di Rive Editor (Hierarchy, ikon artboard) — harus sama persis, termasuk huruf besar/kecil. */
const ARTBOARD_NAME = 'main 2';

const STATE_MACHINE_NAME = 'State Machine 1';

const VISAME_CTRL_VM_PATH = 'visameCtrl';

/** Properti ViewModel number untuk viseme — nama harus sama persis dengan Rive Editor. */
const VISEME_NUMBER_VM_PATHS = [
  'viseme_MBP',
  'viseme_FV',
  'viseme_0',
  'viseme_Ouw',
  'viseme_E',
  'viseme_A',
  'viseme_AH',
  'viseme_CHJ',
  'viseme_CDGK',
  'viseme_LDT',
] as const;

/** Trigger ViewModel — path harus sama persis dengan Rive Editor (huruf besar/kecil). */
const EXTRA_VM_TRIGGERS: { path: string; label: string }[] = [
  { path: 'trigger_curiousBad', label: 'curiousBad' },
  { path: 'trigger_nodding', label: 'nodding' },
  { path: 'trigger_raisingArms', label: 'raisingArms' },
  { path: 'trigger_thumbsup', label: 'thumbsup' },
  { path: 'trigger_wink', label: 'wink' },
  { path: 'trigger_neutral', label: 'neutral' },
  { path: 'trigger_idle', label: 'idle' },
  { path: 'trigger_curious', label: 'curious' },
];

type VmTriggerButtonProps = {
  path: string;
  label: string;
  disabled: boolean;
  viewModelInstance: Parameters<typeof useRiveTrigger>[1];
};

function VmTriggerButton({ path, label, disabled, viewModelInstance }: VmTriggerButtonProps): React.ReactElement {
  const { trigger } = useRiveTrigger(path, viewModelInstance);
  return (
    <Pressable
      onPress={trigger}
      disabled={disabled}
      style={({ pressed }) => [
        styles.triggerChip,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={styles.triggerChipLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

type VmNumberInputRowProps = {
  path: string;
  disabled: boolean;
  viewModelInstance: Parameters<typeof useRiveNumber>[1];
  riveViewRef: ReturnType<typeof useRive>['riveViewRef'];
};

function VmNumberInputRow({
  path,
  disabled,
  viewModelInstance,
  riveViewRef,
}: VmNumberInputRowProps): React.ReactElement {
  const { value: vmValue, error: vmError } = useRiveNumber(path, viewModelInstance);
  const [draft, setDraft] = useState('');
  const draftDirtyRef = useRef(false);

  useEffect(() => {
    if (draftDirtyRef.current) return;
    if (vmValue === undefined || vmValue === null) return;
    setDraft(String(vmValue));
  }, [vmValue]);

  useEffect(() => {
    if (viewModelInstance != null) return;
    draftDirtyRef.current = false;
  }, [viewModelInstance]);

  const commit = useCallback(() => {
    const normalized = draft.trim().replace(',', '.');
    if (normalized === '') return;
    const n = Number(normalized);
    if (!Number.isFinite(n)) return;

    let applied = false;
    if (viewModelInstance) {
      const prop = viewModelInstance.numberProperty(path);
      if (prop) {
        if (typeof prop.set === 'function') {
          prop.set(n);
        } else {
          prop.value = n;
        }
        applied = true;
      }
    }

    if (!applied && riveViewRef) {
      try {
        riveViewRef.setNumberInputValue(path, n);
      } catch {
        /* properti VM saja, bukan input state machine */
      }
    }

    riveViewRef?.playIfNeeded();
    draftDirtyRef.current = false;
    setDraft(String(n));
  }, [draft, path, viewModelInstance, riveViewRef]);

  return (
    <View style={styles.numberRow}>
      <Text style={styles.numberLabel}>{path}</Text>
      {vmError ? (
        <Text style={styles.numberError}>
          ViewModel: {vmError.message} — coba cek nama properti / tipe (number) di Rive.
        </Text>
      ) : null}
      <View style={styles.numberInputRow}>
        <TextInput
          value={draft}
          onChangeText={(t) => {
            draftDirtyRef.current = true;
            setDraft(t);
          }}
          onSubmitEditing={commit}
          editable={!disabled}
          keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
          returnKeyType="done"
          blurOnSubmit
          placeholder="0"
          placeholderTextColor="#64748b"
          style={styles.numberInput}
        />
        <Pressable
          onPress={commit}
          disabled={disabled}
          style={({ pressed }) => [
            styles.okButton,
            disabled && styles.buttonDisabled,
            pressed && !disabled && styles.buttonPressed,
          ]}
        >
          <Text style={styles.okButtonLabel}>OK</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Log Metro + panel di layar. `false` untuk build rilis. */
const SHOW_VM_DEBUG = __DEV__;

export default function RiveScreenImpl(): React.ReactElement {
  const { riveFile } = useRiveFile(require('../../assets/rive/new_emma_angga_Demodev.riv'));
  const { setHybridRef, riveViewRef } = useRive();
  const { instance: viewModelInstance } = useViewModelInstance(riveViewRef);

  const { value: visameCtrlVm, error: visameCtrlError } = useRiveBoolean(
    VISAME_CTRL_VM_PATH,
    viewModelInstance
  );

  const [viewModelNamesInFile, setViewModelNamesInFile] = useState<string[]>([]);

  const { trigger: firePlayIdleTalk } = useRiveTrigger('playIdleTalk', viewModelInstance);
  const { trigger: fireStopIdleTalk } = useRiveTrigger('stopIdleTalk', viewModelInstance);

  useEffect(() => {
    if (!riveFile || !SHOW_VM_DEBUG) return;
    const listNames = riveFile.getViewModelNamesAsync;
    if (typeof listNames !== 'function') {
      if (__DEV__) {
        console.warn('[Rive file] getViewModelNamesAsync tidak tersedia pada instance ini — lewati debug nama VM.');
      }
      return;
    }
    let cancelled = false;
    listNames
      .call(riveFile)
      .then((names) => {
        if (cancelled) return;
        const list = names ?? [];
        setViewModelNamesInFile(list);
        console.log('[Rive file] ViewModel names in .riv:', list);
      })
      .catch((e) => {
        console.warn('[Rive file] getViewModelNamesAsync failed', e);
      });
    return () => {
      cancelled = true;
    };
  }, [riveFile, SHOW_VM_DEBUG]);

  useEffect(() => {
    if (!SHOW_VM_DEBUG) return;
    console.log('[Rive VM]', {
      visameCtrl: visameCtrlVm,
      visameCtrl_error: visameCtrlError?.message ?? null,
      vmReady: viewModelInstance != null,
      instanceName: viewModelInstance?.instanceName ?? null,
    });
  }, [SHOW_VM_DEBUG, visameCtrlVm, visameCtrlError, viewModelInstance]);

  const onVisameCtrlChange = useCallback(
    (next: boolean) => {
      if (!viewModelInstance) return;
      const prop = viewModelInstance.booleanProperty(VISAME_CTRL_VM_PATH);
      if (prop) {
        if (typeof prop.set === 'function') {
          prop.set(next);
        } else {
          prop.value = next;
        }
      }
      riveViewRef?.playIfNeeded();
    },
    [viewModelInstance, riveViewRef]
  );

  const vmReady = viewModelInstance != null;

  const fmt = (v: unknown) => (v === undefined ? 'undefined' : v === null ? 'null' : String(v));

  const { width: winW, height: winH } = useWindowDimensions();
  const riveStageHeight = Math.round(Math.min(winH * 0.6, Math.max(winW * 0.95, 300)));

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#0B1220" />
      <View style={styles.pageColumn}>
        <View style={[styles.riveStage, { height: riveStageHeight }]}>
          {riveFile ? (
            <RiveView
              hybridRef={setHybridRef}
              file={riveFile}
              artboardName={ARTBOARD_NAME}
              stateMachineName={STATE_MACHINE_NAME}
              autoPlay
              dataBind={DataBindMode.Auto}
              {...({ enableAutoBind: true } as Record<string, unknown>)}
              fit={Fit.Cover}
              alignment={Alignment.Center}
              style={[styles.rive, { transform: [{ scale: RIVE_VIEW_SCALE }] }]}
            />
          ) : (
            <View style={styles.rive} />
          )}
        </View>

        <ScrollView
          style={styles.controlsScroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
        <View style={styles.numberRow}>
          <Text style={styles.numberLabel}>{VISAME_CTRL_VM_PATH}</Text>
          {visameCtrlError ? (
            <Text style={styles.numberError}>VM: {visameCtrlError.message}</Text>
          ) : null}
          <View style={styles.switchRow}>
            <Text style={styles.switchCaption}>visameCtrl</Text>
            <Switch
              value={visameCtrlVm === true}
              onValueChange={onVisameCtrlChange}
              disabled={!vmReady}
              trackColor={{ false: '#334155', true: '#1d4ed8' }}
              thumbColor={visameCtrlVm === true ? '#f8fafc' : '#94a3b8'}
              ios_backgroundColor="#334155"
            />
          </View>
        </View>

        <View style={styles.triggersSection}>
          <Text style={styles.triggersSectionTitle}>Viseme (number)</Text>
          {VISEME_NUMBER_VM_PATHS.map((path) => (
            <VmNumberInputRow
              key={path}
              path={path}
              disabled={!vmReady}
              viewModelInstance={viewModelInstance}
              riveViewRef={riveViewRef}
            />
          ))}
        </View>

        <View style={styles.buttonsRow}>
          <Pressable
            onPress={firePlayIdleTalk}
            disabled={!vmReady}
            style={({ pressed }) => [
              styles.button,
              styles.buttonPlay,
              !vmReady && styles.buttonDisabled,
              pressed && vmReady && styles.buttonPressed,
            ]}
          >
            <Text style={styles.buttonLabel}>playIdleTalk</Text>
          </Pressable>
          <Pressable
            onPress={fireStopIdleTalk}
            disabled={!vmReady}
            style={({ pressed }) => [
              styles.button,
              styles.buttonStop,
              !vmReady && styles.buttonDisabled,
              pressed && vmReady && styles.buttonPressed,
            ]}
          >
            <Text style={styles.buttonLabel}>stopIdleTalk</Text>
          </Pressable>
        </View>

        <View style={styles.triggersSection}>
          <Text style={styles.triggersSectionTitle}>Gesture triggers</Text>
          <View style={styles.triggersGrid}>
            {EXTRA_VM_TRIGGERS.map((t) => (
              <VmTriggerButton
                key={t.path}
                path={t.path}
                label={t.label}
                disabled={!vmReady}
                viewModelInstance={viewModelInstance}
              />
            ))}
          </View>
        </View>

        {SHOW_VM_DEBUG ? (
          <View style={styles.debugPanel}>
            <Text style={styles.debugTitle}>Debug (VM)</Text>
            <Text style={styles.debugLine}>
              VM instance: {vmReady ? viewModelInstance?.instanceName ?? '(no name)' : '—'}
            </Text>
            <Text style={styles.debugLine}>
              visameCtrl: {fmt(visameCtrlVm)}
              {visameCtrlError ? ` | ERR: ${visameCtrlError.message}` : ''}
            </Text>
            <Text style={styles.debugLine}>
              ViewModels di file:{' '}
              {viewModelNamesInFile.length ? viewModelNamesInFile.join(', ') : '— (async…)'}
            </Text>
            <Text style={styles.debugHint}>Log Metro: `[Rive VM]` + `[Rive file]`.</Text>
          </View>
        ) : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0B1220',
  },
  pageColumn: {
    flex: 1,
  },
  riveStage: {
    width: '100%',
    alignSelf: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.25)',
    backgroundColor: '#111827',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.2,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 6,
      },
      default: {},
    }),
  },
  controlsScroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
    backgroundColor: '#0B1220',
  },
  rive: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  numberRow: {
    width: '100%',
    alignSelf: 'stretch',
    gap: 8,
  },
  numberLabel: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  numberError: {
    color: '#fca5a5',
    fontSize: 12,
    lineHeight: 18,
  },
  numberInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  numberInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    borderRadius: 12,
    color: '#f8fafc',
    fontSize: 18,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
  },
  okButton: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    justifyContent: 'center',
  },
  okButtonLabel: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchCaption: {
    color: '#cbd5e1',
    fontSize: 15,
    flex: 1,
    paddingRight: 12,
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    alignSelf: 'stretch',
  },
  triggersSection: {
    width: '100%',
    alignSelf: 'stretch',
    gap: 10,
  },
  triggersSectionTitle: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  triggersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  triggerChip: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#1e3a5f',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    minWidth: '30%',
    maxWidth: '48%',
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  triggerChipLabel: {
    color: '#e2e8f0',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPlay: {
    backgroundColor: '#15803d',
  },
  buttonStop: {
    backgroundColor: '#475569',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonLabel: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '600',
  },
  debugPanel: {
    width: '100%',
    alignSelf: 'stretch',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: '#0f172a',
    padding: 12,
    gap: 6,
  },
  debugTitle: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 4,
  },
  debugLine: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    lineHeight: 16,
  },
  debugHint: {
    color: '#64748b',
    fontSize: 10,
    marginTop: 6,
    lineHeight: 14,
  },
});
