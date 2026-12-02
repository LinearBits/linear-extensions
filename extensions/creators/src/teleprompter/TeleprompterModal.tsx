import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  Bookmark,
  Check,
  Contrast,
  Download,
  Edit3,
  EyeOff,
  Flag,
  History,
  Keyboard,
  Layers,
  ListTree,
  Mic,
  Minus,
  MoreHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Redo2,
  Repeat,
  RotateCcw,
  Scan,
  Search,
  Sliders,
  Sparkles,
  Square,
  Star,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES,
  recordingShortcutCommand,
  shortcutKeyFromEvent,
  useRecordingToolsRemote,
} from '@linearbits/recording-tools';
import {
  acceptRedlineInTranscript,
  addRedlineToTranscriptLine,
  extractScriptRedlineAuditItems,
  formatRedlineToken,
  formatSecondsToTimestamp,
  formatTranscriptAsSrt,
  formatTranscriptAsVtt,
  formatTranscriptForCopy,
  formatYouTubeChapters,
  parseLineRedlineSpans,
  parseTranscriptLines,
  resolveRedlineText,
  revertRedlineInTranscript,
  updateRedlineInTranscript,
  updateTranscriptLineText,
} from './promptTranscript';
import { loadTeleprompterSettings, persistTeleprompterSettings } from './teleprompterSettings';
import type {
  TeleprompterSettings,
  YouTubeScriptItem,
  YouTubeScriptRetake,
  YouTubeScriptVersion,
} from './types';
import {
  popOutFailureMessage,
  popOutSupport,
  usePromptPopOut,
  type PopOutHost,
} from './usePromptPopOut';
import { useGamepadClicker } from './useGamepadClicker';
import { useStudioScreenRecorder } from './useStudioScreenRecorder';
import {
  COLUMN_WIDTH,
  FILLER_WORDS,
  FONT_FAMILY_MAP,
  FONT_WEIGHT_MAP,
  LETTER_SPACING_MAP,
  PIP_PRESET_SIZES,
  POP_OUT_SIZE,
  RECORDING_TOOLS,
  SHORTCUTS,
  TOOL_ICONS,
  clock,
  confirmInWindow,
  isEditableTarget,
  isNumberOrComplexityToken,
  playSyncBeep,
  progressKey,
  readProgress,
  speechRecognitionCtor,
  splitBionicWord,
  writeProgress,
  type SettingsDeckTab,
} from './teleprompterModalHelpers';
import { TeleprompterReviewDrawers } from './TeleprompterReviewDrawers';
import { TeleprompterStudioDeck } from './TeleprompterStudioDeck';
import './teleprompter.css';

export interface TeleprompterModalProps {
  script: YouTubeScriptItem;
  activeVersion: YouTubeScriptVersion;
  initialLineIndex?: number;
  initialWindowMode?: TeleprompterSettings['windowMode'];
  /** Overrides the saved "pop out by default" preference for this launch. */
  initialPopOut?: boolean | undefined;
  /** Bumped to pop an already-open prompter out (the header's Float prompter). */
  popOutRequest?: number | undefined;
  /**
   * An always-on-top window the caller already opened and owns. The prompter renders into it
   * for its whole life: it never docks back, and the caller handles the window closing.
   */
  pipHost?: PopOutHost | null | undefined;
  onSwitchVersion: (versionId: string) => void;
  onAddBookmark: (payload: {
    lineIndex: number;
    chapterTitle: string;
    timestampLabel: string;
    excerpt: string;
    note: string;
  }) => void;
  onRemoveBookmark?: (bookmarkId: string) => void;
  onUpdateRetakes?: (retakes: YouTubeScriptRetake[]) => void;
  onUpdateTranscript?: (nextTranscript: string) => void;
  saveSettings?: (settings: TeleprompterSettings) => TeleprompterSettings;
  externalTools?: boolean;
  recordingToolsEnabled?: boolean;
  compactPopOut?: boolean;
  compactControls?: boolean;
  embedded?: boolean;
  onCaptureSourceReady?: (surface: 'browser' | 'window' | 'monitor' | null) => Promise<void> | void;
  onClose: () => void;
}

export function TeleprompterModal({
  script,
  activeVersion,
  initialLineIndex = 0,
  initialWindowMode,
  initialPopOut,
  popOutRequest,
  pipHost,
  onSwitchVersion,
  onAddBookmark,
  onRemoveBookmark,
  onUpdateRetakes,
  onUpdateTranscript,
  saveSettings = persistTeleprompterSettings,
  externalTools = false,
  recordingToolsEnabled = true,
  compactPopOut = false,
  compactControls = false,
  embedded = false,
  onCaptureSourceReady,
  onClose,
}: TeleprompterModalProps) {
  const [settings, setSettings] = useState<TeleprompterSettings>(() => {
    const loaded = loadTeleprompterSettings();
    return initialWindowMode ? { ...loaded, windowMode: initialWindowMode } : loaded;
  });
  const opaqueThemeRef = useRef<TeleprompterSettings['theme']>(
    settings.theme === 'transparent' ? 'studio-dark' : settings.theme,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [cleanView, setCleanView] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState(initialLineIndex);
  const [activeWordIdx, setActiveWordIdx] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showCompactActions, setShowCompactActions] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsDeckTab>('pacing');
  const [showBookmarksDrawer, setShowBookmarksDrawer] = useState(false);
  const [showRetakesDrawer, setShowRetakesDrawer] = useState(false);
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showRemoteToolsDeck, setShowRemoteToolsDeck] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookmarkNoteInput, setBookmarkNoteInput] = useState('');
  const [takeNumber, setTakeNumber] = useState(1);
  const [showSlate, setShowSlate] = useState(false);
  const [fillerCount, setFillerCount] = useState(0);
  const [spokenWordTally, setSpokenWordTally] = useState(0);
  const [editingLineIdx, setEditingLineIdx] = useState<number | null>(null);
  const [editingLineText, setEditingLineText] = useState('');
  const [inlineStrikeText, setInlineStrikeText] = useState('');
  const [inlineReplaceText, setInlineReplaceText] = useState('');
  const [inlineCommentText, setInlineCommentText] = useState('');
  const [speculateStrikeInput, setSpeculateStrikeInput] = useState('');
  const [speculateReplaceInput, setSpeculateReplaceInput] = useState('');
  const [speculateCommentInput, setSpeculateCommentInput] = useState('');
  const [editingAuditItem, setEditingAuditItem] = useState<{
    lineIndex: number;
    spanIndex: number;
  } | null>(null);
  const [transcriptOverride, setTranscriptOverride] = useState<string | null>(null);
  const [lineOverrides, setLineOverrides] = useState<Record<number, string>>({});
  const tapTimesRef = useRef<number[]>([]);

  // Every version's retakes: saving is a full replace, so the list keeps the ones not on screen.
  const [allRetakes, setAllRetakes] = useState<YouTubeScriptRetake[]>(() => script.retakes ?? []);
  const allRetakesRef = useRef(allRetakes);
  const syncedRetakesRef = useRef(script.retakes);
  const unsavedRetakeIdsRef = useRef(new Set<string>());
  // Follow retakes saved elsewhere, keeping takes marked here that the save has not echoed yet.
  useEffect(() => {
    if (syncedRetakesRef.current === script.retakes) return;
    syncedRetakesRef.current = script.retakes;
    const saved = script.retakes ?? [];
    for (const entry of saved) if (entry.id) unsavedRetakeIdsRef.current.delete(entry.id);
    const unsaved = allRetakesRef.current.filter(
      (entry) => entry.id && unsavedRetakeIdsRef.current.has(entry.id),
    );
    const next = [...saved, ...unsaved];
    allRetakesRef.current = next;
    setAllRetakes(next);
  }, [script.retakes]);
  const retakes = useMemo(
    () => allRetakes.filter((entry) => !entry.versionId || entry.versionId === activeVersion.id),
    [activeVersion.id, allRetakes],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string>('Voice Ready');
  const [showObsTestBanner, setShowObsTestBanner] = useState(false);
  const storageKey = progressKey(script.id, activeVersion.id);
  const [resume, setResume] = useState(() => ({
    key: storageKey,
    line: initialLineIndex === 0 ? readProgress(storageKey) : null,
  }));
  const resumeLine = resume.key === storageKey ? resume.line : null;

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Map<number, HTMLElement>>(new Map());
  const noticeTimerRef = useRef<number | null>(null);

  const capture = useStudioScreenRecorder(script.title);
  const {
    begin: beginCapture,
    pause: pauseCapture,
    resume: resumeCapture,
    stop: stopCapture,
  } = capture;
  const recordingLive = capture.status === 'recording' || capture.status === 'paused';
  const takeUnsaved = capture.status === 'saving' || capture.hasClip;
  // The PiP window is already gone, so a running or unsaved take keeps the prompter docked here.
  const {
    host: ownHost,
    open: openPopOut,
    dock,
  } = usePromptPopOut(() => {
    if (recordingLive || takeUnsaved) {
      showNotice(
        recordingLive
          ? 'Pop-out closed — still recording'
          : 'Pop-out closed — save your take before closing',
      );
      return;
    }
    onClose();
  }, compactPopOut);
  const host = pipHost ?? ownHost;
  const support = useMemo(() => popOutSupport(), []);
  const {
    snapshot: remoteTools,
    send: sendTool,
    target: toolTarget,
  } = useRecordingToolsRemote(
    recordingToolsEnabled,
    recordingToolsEnabled && (Boolean(host) || externalTools),
  );
  const tools = recordingToolsEnabled ? remoteTools : null;

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 2400);
  }, []);

  // Reset local overrides when switching version or when external transcript changes
  useEffect(() => {
    setTranscriptOverride(null);
    setLineOverrides({});
    setEditingLineIdx(null);
  }, [activeVersion.id, activeVersion.transcript]);

  const effectiveTranscript = useMemo(() => {
    const base = transcriptOverride ?? activeVersion.transcript;
    if (Object.keys(lineOverrides).length === 0) return base;
    const rawNonEmpty = String(base || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return rawNonEmpty.map((line, idx) => lineOverrides[idx] ?? line).join('\n\n');
  }, [activeVersion.transcript, lineOverrides, transcriptOverride]);

  const redlineMode = settings.redlineMode ?? 'speculate';

  const redlineAuditItems = useMemo(
    () => extractScriptRedlineAuditItems(effectiveTranscript, settings.wpm),
    [effectiveTranscript, settings.wpm],
  );

  const allLines = useMemo(
    () => parseTranscriptLines(effectiveTranscript, settings.wpm),
    [effectiveTranscript, settings.wpm],
  );

  const visibleLines = useMemo(
    () => (settings.showCues ? allLines : allLines.filter((l) => !l.kind.startsWith('cue-'))),
    [allLines, settings.showCues],
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return visibleLines.filter((l) => l.text.toLowerCase().includes(q));
  }, [searchQuery, visibleLines]);

  const chapters = useMemo(() => allLines.filter((l) => l.kind === 'chapter'), [allLines]);

  const currentLine =
    visibleLines.find((l) => l.index === activeLineIdx) ??
    visibleLines.find((l) => l.index > activeLineIdx) ??
    visibleLines[0] ??
    allLines[0];

  const activePosition = visibleLines.findIndex((l) => l.index === activeLineIdx);

  useEffect(() => {
    if (visibleLines.length === 0) return;
    if (!visibleLines.some((l) => l.index === activeLineIdx) && currentLine) {
      setActiveLineIdx(currentLine.index);
      setActiveWordIdx(0);
    }
  }, [visibleLines, activeLineIdx, currentLine]);

  // On a version switch the line index still points into the old transcript:
  // it restarts at the top instead of becoming the new version's resume point.
  const progressKeyRef = useRef(storageKey);
  useEffect(() => {
    if (progressKeyRef.current !== storageKey) {
      progressKeyRef.current = storageKey;
      setResume({
        key: storageKey,
        line: initialLineIndex === 0 ? readProgress(storageKey) : null,
      });
      setActiveLineIdx(0);
      setActiveWordIdx(0);
      setElapsedSeconds(0);
      return;
    }
    if (activeLineIdx > 0) writeProgress(storageKey, activeLineIdx);
  }, [activeLineIdx, initialLineIndex, storageKey]);

  const upcomingCue = useMemo(() => {
    return allLines.find(
      (l) => l.index >= activeLineIdx && (l.kind.startsWith('cue-') || l.kind === 'chapter'),
    );
  }, [allLines, activeLineIdx]);

  const currentChapter = useMemo(
    () => [...chapters].reverse().find((c) => c.index <= activeLineIdx) ?? null,
    [chapters, activeLineIdx],
  );

  const totalSpokenWords = useMemo(
    () => allLines.reduce((sum, l) => sum + l.spokenWords, 0),
    [allLines],
  );
  const wordsPerSecond = Math.max(1.2, settings.wpm / 60);
  const totalSeconds = useMemo(
    () => Math.round(totalSpokenWords / wordsPerSecond),
    [totalSpokenWords, wordsPerSecond],
  );
  const expectedSeconds = (currentLine?.cumulativeSeconds ?? 0) + activeWordIdx / wordsPerSecond;
  const remainingSeconds = Math.max(0, totalSeconds - expectedSeconds);
  const progress = totalSeconds > 0 ? Math.min(1, expectedSeconds / totalSeconds) : 0;
  // Positive: reading slower than the script's pace at this WPM.
  const paceDelta = Math.round(elapsedSeconds - expectedSeconds);
  const pace =
    elapsedSeconds < 5
      ? null
      : Math.abs(paceDelta) < 4
        ? { tone: 'on', label: 'On pace' }
        : paceDelta > 0
          ? { tone: 'behind', label: `+${clock(paceDelta)}` }
          : { tone: 'ahead', label: `−${clock(-paceDelta)}` };

  const liveRollingWpm = useMemo(() => {
    if (elapsedSeconds < 5) return null;
    const wordsRead =
      allLines.filter((l) => l.index < activeLineIdx).reduce((acc, l) => acc + l.spokenWords, 0) +
      activeWordIdx;
    const effectiveWords = Math.max(wordsRead, spokenWordTally);
    return Math.max(60, Math.min(280, Math.round((effectiveWords / elapsedSeconds) * 60)));
  }, [activeLineIdx, activeWordIdx, allLines, elapsedSeconds, spokenWordTally]);

  const isOvertime =
    (settings.overtimeAlertMin ?? 0) > 0 && elapsedSeconds >= (settings.overtimeAlertMin ?? 0) * 60;

  const activeLineIdxRef = useRef(activeLineIdx);
  activeLineIdxRef.current = activeLineIdx;
  const activeWordIdxRef = useRef(activeWordIdx);
  activeWordIdxRef.current = activeWordIdx;
  const currentLineSpokenWordsRef = useRef(currentLine?.spokenWords || 4);
  currentLineSpokenWordsRef.current = currentLine?.spokenWords || 4;

  const updateSetting = useCallback(
    <K extends keyof TeleprompterSettings>(key: K, value: TeleprompterSettings[K]) => {
      setSettings((prev) => saveSettings({ ...prev, [key]: value }));
    },
    [saveSettings],
  );

  const toggleTransparent = useCallback(() => {
    if (settings.theme === 'transparent') updateSetting('theme', opaqueThemeRef.current);
    else {
      opaqueThemeRef.current = settings.theme;
      updateSetting('theme', 'transparent');
    }
  }, [settings.theme, updateSetting]);

  const jumpTo = useCallback((index: number) => {
    setActiveLineIdx(index);
    setActiveWordIdx(0);
  }, []);

  const stepLine = useCallback(
    (direction: 1 | -1) => {
      const target =
        direction > 0
          ? visibleLines.find((l) => l.index > activeLineIdx)
          : [...visibleLines].reverse().find((l) => l.index < activeLineIdx);
      if (target) jumpTo(target.index);
    },
    [activeLineIdx, jumpTo, visibleLines],
  );

  const jumpChapter = useCallback(
    (direction: 1 | -1) => {
      const target =
        direction > 0
          ? chapters.find((c) => c.index > activeLineIdx)
          : [...chapters].reverse().find((c) => c.index < activeLineIdx);
      if (target) jumpTo(target.index);
    },
    [activeLineIdx, chapters, jumpTo],
  );

  const nudgeWpm = useCallback(
    (delta: number) => updateSetting('wpm', Math.min(220, Math.max(90, settings.wpm + delta))),
    [settings.wpm, updateSetting],
  );

  const nudgeFont = useCallback(
    (delta: number) =>
      updateSetting('fontSize', Math.min(64, Math.max(22, settings.fontSize + delta))),
    [settings.fontSize, updateSetting],
  );

  const handleTapTempo = useCallback(() => {
    const now = performance.now();
    const recent = [...tapTimesRef.current.filter((t) => now - t < 4000), now];
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      const intervals: number[] = [];
      for (let i = 1; i < recent.length; i++) {
        intervals.push(recent[i]! - recent[i - 1]!);
      }
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const tappedWpm = Math.min(220, Math.max(90, Math.round(60000 / Math.max(250, avgMs))));
      updateSetting('wpm', tappedWpm);
      showNotice(`Tap tempo: ${tappedWpm} WPM`);
    } else {
      showNotice('Tap again at your speaking rhythm...');
    }
  }, [showNotice, updateSetting]);

  const handleAutoFitTargetDuration = useCallback(
    (targetSec: number) => {
      const safeSec = Math.max(30, targetSec);
      const fittedWpm = Math.min(
        220,
        Math.max(90, Math.round((Math.max(10, totalSpokenWords) / safeSec) * 60)),
      );
      updateSetting('targetDurationSec', safeSec);
      updateSetting('wpm', fittedWpm);
      showNotice(`Auto-fit ${clock(safeSec)} → ${fittedWpm} WPM`);
    },
    [showNotice, totalSpokenWords, updateSetting],
  );

  const triggerSlateFlash = useCallback(() => {
    setShowSlate(true);
    if (settings.countInBeep) playSyncBeep(1046, 160);
    window.setTimeout(() => setShowSlate(false), 1800);
  }, [settings.countInBeep]);

  const togglePlayback = useCallback(() => {
    if (isPlaying || countdown !== null) {
      setIsPlaying(false);
      setCountdown(null);
    } else if (settings.countInSeconds > 0) {
      setCountdown(settings.countInSeconds);
      if (settings.countInBeep) playSyncBeep(660, 80);
    } else {
      setIsPlaying(true);
    }
  }, [isPlaying, countdown, settings.countInBeep, settings.countInSeconds]);

  const resetPrompter = () => {
    setIsPlaying(false);
    setCountdown(null);
    jumpTo(0);
    setElapsedSeconds(0);
    writeProgress(storageKey, 0);
    setResume({ key: storageKey, line: null });
  };

  const popOut = useCallback(async () => {
    const presetSize = settings.pipPresetSize
      ? PIP_PRESET_SIZES[settings.pipPresetSize]
      : undefined;
    const result = await openPopOut(
      presetSize ?? POP_OUT_SIZE[settings.windowMode] ?? POP_OUT_SIZE.floating,
      `${script.title} · Teleprompter`,
    );
    const message = popOutFailureMessage(result);
    if (message) showNotice(message);
  }, [openPopOut, script.title, settings.pipPresetSize, settings.windowMode, showNotice]);

  const togglePopOut = useCallback(() => {
    if (pipHost) return;
    if (host) dock();
    else void popOut();
  }, [dock, host, pipHost, popOut]);

  // Launch straight into the always-on-top window while the opening click still counts as a
  // user gesture; browsers without it stay in the page quietly.
  const autoPopOut = useRef(initialPopOut ?? settings.popOut);
  useEffect(() => {
    if (!autoPopOut.current) return;
    autoPopOut.current = false;
    if (support === 'ready') void popOut();
    else if (initialPopOut) {
      showNotice(popOutFailureMessage(support === 'embedded' ? 'embedded' : 'unsupported') ?? '');
    }
  }, [initialPopOut, popOut, showNotice, support]);

  const handledPopOutRequest = useRef(popOutRequest);
  useEffect(() => {
    if (popOutRequest === handledPopOutRequest.current) return;
    handledPopOutRequest.current = popOutRequest;
    void popOut();
  }, [popOut, popOutRequest]);

  useEffect(() => {
    if (countdown === null) return;
    const timer = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
        if (settings.countInBeep) playSyncBeep(660, 80);
      } else {
        setCountdown(null);
        if (settings.countInBeep) playSyncBeep(987, 140);
        setIsPlaying(true);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, settings.countInBeep]);

  // Auto-advance timer when playing
  useEffect(() => {
    if (!isPlaying || visibleLines.length === 0) return;

    const rampMultiplier =
      settings.speedRamp && activeLineIdx < 5 ? 0.78 + activeLineIdx * 0.045 : 1;
    const effectiveWpm = Math.max(80, Math.round(settings.wpm * rampMultiplier));
    const baseMsPerWord = Math.max(180, Math.round((60 / effectiveWpm) * 1000));
    const chunkStep = settings.phraseChunkWords ?? 1;

    // Voice follow is driven by speech; without the Web Speech API it paces like Auto WPM.
    const voiceFollow = settings.mode === 'Voice Follow (Web Speech)';
    if (voiceFollow && speechRecognitionCtor()) return;

    if (settings.mode === 'Auto WPM Karaoke' || voiceFollow) {
      const curLineObj = visibleLines.find((l) => l.index === activeLineIdx);
      const curLineSpoken = curLineObj
        ? resolveRedlineText(
            curLineObj.text,
            redlineMode === 'original' ? 'original' : 'replacement',
          )
        : '';
      const curWords = curLineSpoken.split(/\s+/).filter(Boolean);
      const curToken = curWords[activeWordIdx] ?? '';
      let punctExtra = 0;
      if (settings.punctuationPause && settings.punctuationPause !== 'off') {
        const mult = settings.punctuationPause === 'dramatic' ? 1.8 : 1.35;
        if (/[.?!—]$/.test(curToken)) punctExtra = Math.round(baseMsPerWord * (mult - 1));
        else if (/[,;:]$/.test(curToken)) punctExtra = Math.round(baseMsPerWord * 0.25);
      }
      const intervalMs = baseMsPerWord * chunkStep + punctExtra;

      const timer = window.setInterval(() => {
        const wordsInCurrent = Math.max(1, currentLineSpokenWordsRef.current);
        const curWord = activeWordIdxRef.current;
        const curLine = activeLineIdxRef.current;
        if (curWord + chunkStep < wordsInCurrent) {
          activeWordIdxRef.current = curWord + chunkStep;
          setActiveWordIdx(curWord + chunkStep);
          return;
        }
        const loopStart = settings.loopStartLine ?? null;
        const loopEnd = settings.loopEndLine ?? null;
        if (loopStart !== null && loopEnd !== null && curLine >= loopEnd) {
          activeLineIdxRef.current = loopStart;
          activeWordIdxRef.current = 0;
          setActiveLineIdx(loopStart);
          setActiveWordIdx(0);
          return;
        }
        const nextItem = visibleLines.find((l) => l.index > curLine);
        if (!nextItem) {
          setIsPlaying(false);
          return;
        }
        if (
          settings.autoPauseOnDemo &&
          (nextItem.kind === 'cue-demo' ||
            (nextItem.kind === 'cue-action' && /PAUSE|DEMO/i.test(nextItem.text)))
        ) {
          activeLineIdxRef.current = nextItem.index;
          activeWordIdxRef.current = 0;
          setActiveLineIdx(nextItem.index);
          setActiveWordIdx(0);
          setIsPlaying(false);
          showNotice(`Auto-paused at [${nextItem.cueTag ?? 'DEMO'}]`);
          return;
        }
        activeLineIdxRef.current = nextItem.index;
        activeWordIdxRef.current = 0;
        setActiveLineIdx(nextItem.index);
        setActiveWordIdx(0);
      }, intervalMs);
      return () => window.clearInterval(timer);
    }

    if (settings.mode === 'Manual Step') {
      return;
    }

    // Smooth Scroll mode
    const scrollInterval = window.setInterval(() => {
      const el = scrollContainerRef.current;
      if (el) {
        el.scrollTop += Math.max(1, Math.round(settings.scrollSpeedPx / 15));
      }
    }, 66);
    return () => window.clearInterval(scrollInterval);
  }, [
    activeLineIdx,
    activeWordIdx,
    isPlaying,
    redlineMode,
    settings.autoPauseOnDemo,
    settings.loopEndLine,
    settings.loopStartLine,
    settings.mode,
    settings.phraseChunkWords,
    settings.punctuationPause,
    settings.scrollSpeedPx,
    settings.speedRamp,
    settings.wpm,
    showNotice,
    visibleLines,
  ]);

  const handleBookmarkCurrentLine = useCallback(() => {
    if (!currentLine) return;
    onAddBookmark({
      lineIndex: currentLine.index,
      chapterTitle: currentChapter?.text ?? 'Chapter 1',
      timestampLabel: currentLine.cumulativeTimestamp,
      excerpt: currentLine.text.slice(0, 110),
      note: bookmarkNoteInput.trim() || `Teleprompter marker at ${currentLine.cumulativeTimestamp}`,
    });
    setBookmarkNoteInput('');
    showNotice(`Bookmarked line ${currentLine.index + 1}`);
  }, [bookmarkNoteInput, currentChapter, currentLine, onAddBookmark, showNotice]);

  const recordTakeMarker = useCallback(
    (kind: 'retake' | 'golden') => {
      if (!currentLine) return;
      const takeSeconds =
        capture.status === 'recording' || capture.status === 'paused'
          ? capture.elapsed
          : elapsedSeconds;
      const id = `${script.id}:${kind}:${Date.now().toString(36)}`;
      const entry: YouTubeScriptRetake = {
        id,
        time: formatSecondsToTimestamp(takeSeconds),
        lineIndex: currentLine.index,
        text: `${kind === 'golden' ? '★ GOLDEN ' : ''}[Take #${takeNumber}] ${currentLine.text.slice(0, 64)}`,
        versionId: activeVersion.id,
        kind,
        takeNumber,
      };
      const next = [...allRetakesRef.current, entry];
      unsavedRetakeIdsRef.current.add(id);
      allRetakesRef.current = next;
      setAllRetakes(next);
      onUpdateRetakes?.(next);
      if (kind === 'golden') {
        showNotice(`★ Golden take marked at ${formatSecondsToTimestamp(takeSeconds)}`);
      } else {
        showNotice(`Retake marked at ${formatSecondsToTimestamp(takeSeconds)}`);
      }
    },
    [
      activeVersion.id,
      capture.elapsed,
      capture.status,
      currentLine,
      elapsedSeconds,
      onUpdateRetakes,
      script.id,
      showNotice,
      takeNumber,
    ],
  );

  const handleMarkRetake = useCallback(() => {
    recordTakeMarker('retake');
  }, [recordTakeMarker]);

  const handleMarkGoldenTake = useCallback(() => {
    recordTakeMarker('golden');
  }, [recordTakeMarker]);

  const applyTranscriptMutation = useCallback(
    (nextTranscript: string, noticeMsg: string) => {
      setLineOverrides({});
      setTranscriptOverride(nextTranscript);
      onUpdateTranscript?.(nextTranscript);
      showNotice(noticeMsg);
    },
    [onUpdateTranscript, showNotice],
  );

  const cycleRedlineMode = useCallback(() => {
    const order: Array<NonNullable<TeleprompterSettings['redlineMode']>> = [
      'speculate',
      'replacement',
      'original',
    ];
    const next = order[(order.indexOf(redlineMode) + 1) % order.length] ?? 'speculate';
    updateSetting('redlineMode', next);
    const label =
      next === 'speculate'
        ? 'Speculate / Audit (show struck + replacement + comments)'
        : next === 'replacement'
          ? 'Clean Replacement (hide struck words & comments)'
          : 'Original Script (ignore replacements)';
    showNotice(`Redline view: ${label}`);
  }, [redlineMode, showNotice, updateSetting]);

  const handleSaveDrawerSpeculation = useCallback(() => {
    const targetLineIdx = editingAuditItem ? editingAuditItem.lineIndex : (currentLine?.index ?? 0);
    const strike = speculateStrikeInput.trim();
    const replace = speculateReplaceInput.trim();
    const comment = speculateCommentInput.trim();
    if (!strike && !replace && !comment) {
      showNotice('Enter words to strike, replacement words, or an audit comment');
      return;
    }
    if (editingAuditItem) {
      const updated = updateRedlineInTranscript(
        effectiveTranscript,
        editingAuditItem.lineIndex,
        editingAuditItem.spanIndex,
        {
          originalText: strike,
          replacementText: replace,
          ...(comment ? { comment } : {}),
        },
      );
      setEditingAuditItem(null);
      setSpeculateStrikeInput('');
      setSpeculateReplaceInput('');
      setSpeculateCommentInput('');
      applyTranscriptMutation(updated, `Updated speculation on line ${targetLineIdx + 1}`);
      return;
    }
    const updated = addRedlineToTranscriptLine(effectiveTranscript, targetLineIdx, {
      originalText: strike,
      replacementText: replace,
      ...(comment ? { comment } : {}),
    });
    setSpeculateStrikeInput('');
    setSpeculateReplaceInput('');
    setSpeculateCommentInput('');
    applyTranscriptMutation(updated, `Added speculation on line ${targetLineIdx + 1}`);
  }, [
    applyTranscriptMutation,
    currentLine?.index,
    editingAuditItem,
    effectiveTranscript,
    showNotice,
    speculateCommentInput,
    speculateReplaceInput,
    speculateStrikeInput,
  ]);

  const beginInlineEdit = useCallback((lineIndex: number, currentRaw: string) => {
    setIsPlaying(false);
    setEditingLineIdx(lineIndex);
    setEditingLineText(currentRaw);
    setInlineStrikeText('');
    setInlineReplaceText('');
    setInlineCommentText('');
  }, []);

  const commitInlineEdit = useCallback(() => {
    if (editingLineIdx === null) return;
    const trimmed = editingLineText.trim();
    if (trimmed) {
      const updatedTranscript = updateTranscriptLineText(
        effectiveTranscript,
        editingLineIdx,
        trimmed,
      );
      applyTranscriptMutation(updatedTranscript, `Updated line ${editingLineIdx + 1}`);
    }
    setEditingLineIdx(null);
  }, [applyTranscriptMutation, editingLineIdx, editingLineText, effectiveTranscript]);

  const handleInsertInlineRedline = useCallback(() => {
    const strike = inlineStrikeText.trim();
    const replace = inlineReplaceText.trim();
    const comment = inlineCommentText.trim();
    if (!strike && !replace && !comment) return;
    const token = formatRedlineToken({
      originalText: strike,
      replacementText: replace,
      ...(comment ? { comment } : {}),
    });
    if (!token) return;
    setEditingLineText((prev) => {
      if (strike && prev.includes(strike)) {
        return prev.replace(strike, token);
      }
      return `${prev.trim()} ${token}`.trim();
    });
    setInlineStrikeText('');
    setInlineReplaceText('');
    setInlineCommentText('');
  }, [inlineCommentText, inlineReplaceText, inlineStrikeText]);

  const closeTopLayer = useCallback((): boolean => {
    if (editingLineIdx !== null) {
      setEditingLineIdx(null);
      return true;
    }
    if (showSearchBar) {
      setShowSearchBar(false);
      return true;
    }
    if (showRemoteToolsDeck) {
      setShowRemoteToolsDeck(false);
      return true;
    }
    if (showShortcuts) {
      setShowShortcuts(false);
      return true;
    }
    if (showSettingsDrawer || showBookmarksDrawer || showRetakesDrawer || showAuditDrawer) {
      setShowSettingsDrawer(false);
      setShowBookmarksDrawer(false);
      setShowRetakesDrawer(false);
      setShowAuditDrawer(false);
      return true;
    }
    return false;
  }, [
    editingLineIdx,
    showAuditDrawer,
    showBookmarksDrawer,
    showRemoteToolsDeck,
    showRetakesDrawer,
    showSearchBar,
    showSettingsDrawer,
    showShortcuts,
  ]);

  // Keys go to whichever window hosts the prompter: the page, or the pop-out when it has focus.
  const hostWindow = host?.win ?? window;
  const wasPlayingBeforeCapturePause = useRef(false);
  const wasCountingBeforeCapturePause = useRef(false);
  const startRecording = useCallback(async () => {
    const started = await beginCapture(hostWindow, settings.recordMic, onCaptureSourceReady);
    if (!started) return;
    if (!isPlaying && countdown === null) {
      if (settings.countInSeconds > 0) setCountdown(settings.countInSeconds);
      else setIsPlaying(true);
    }
  }, [
    beginCapture,
    countdown,
    hostWindow,
    isPlaying,
    onCaptureSourceReady,
    settings.countInSeconds,
    settings.recordMic,
  ]);

  const pauseRecording = useCallback(() => {
    wasPlayingBeforeCapturePause.current = isPlaying;
    wasCountingBeforeCapturePause.current = countdown !== null;
    pauseCapture();
    setIsPlaying(false);
    setCountdown(null);
  }, [pauseCapture, countdown, isPlaying]);

  const resumeRecording = useCallback(() => {
    resumeCapture();
    if (wasCountingBeforeCapturePause.current && settings.countInSeconds > 0)
      setCountdown(settings.countInSeconds);
    else if (wasPlayingBeforeCapturePause.current) setIsPlaying(true);
  }, [resumeCapture, settings.countInSeconds]);

  const stopRecording = useCallback(() => {
    stopCapture();
    setIsPlaying(false);
    setCountdown(null);
  }, [stopCapture]);

  // Closing unmounts the recorder, which would cut a live take short or drop a finished one.
  const requestClose = useCallback(() => {
    if (recordingLive) {
      if (
        confirmInWindow(
          hostWindow,
          'A recording is running. Stop it now? The prompter stays open so you can save the take.',
        )
      )
        stopRecording();
      return;
    }
    if (
      takeUnsaved &&
      !confirmInWindow(
        hostWindow,
        'Close the prompter? Your last take is only kept here — save it first if its download did not start.',
      )
    )
      return;
    onClose();
  }, [hostWindow, onClose, recordingLive, stopRecording, takeUnsaved]);

  const previousCaptureStatus = useRef(capture.status);
  useEffect(() => {
    if (
      (previousCaptureStatus.current === 'recording' ||
        previousCaptureStatus.current === 'paused' ||
        previousCaptureStatus.current === 'saving') &&
      (capture.status === 'ready' || capture.status === 'idle')
    ) {
      setIsPlaying(false);
      setCountdown(null);
    }
    previousCaptureStatus.current = capture.status;
  }, [capture.status]);

  useGamepadClicker(Boolean(settings.gamepadEnabled), {
    togglePlayback,
    stepLine,
    markRetake: handleMarkRetake,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const editable = isEditableTarget(e.target);
      if (!editable && !e.altKey && (e.metaKey || e.ctrlKey) && tools?.open) {
        const key = e.key.toLowerCase();
        const command =
          key === 'y' || (key === 'z' && e.shiftKey) ? 'redo' : key === 'z' ? 'undo' : null;
        if (command) {
          e.preventDefault();
          sendTool({ type: command });
          return;
        }
      }
      if (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey) {
        const key = shortcutKeyFromEvent(e);
        if (key === 'k') {
          e.preventDefault();
          if (capture.status === 'recording' || capture.status === 'paused') stopRecording();
          else if (capture.status === 'idle' || capture.status === 'ready') {
            void startRecording();
          }
          return;
        }
        if (key === 'j') {
          e.preventDefault();
          if (capture.status === 'recording') pauseRecording();
          else if (capture.status === 'paused') resumeRecording();
          return;
        }
        if (key === 'p') {
          e.preventDefault();
          setCleanView((value) => !value);
          return;
        }
        const command =
          host && recordingToolsEnabled && !editable ? recordingShortcutCommand(key) : null;
        if (command) {
          e.preventDefault();
          sendTool(command);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (closeTopLayer()) return;
        if (editable) (e.target as HTMLElement).blur();
        else requestClose();
        return;
      }
      if (editable || e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case ' ':
          togglePlayback();
          break;
        case 'ArrowDown':
        case 'ArrowRight':
        case 'PageDown':
          stepLine(1);
          break;
        case 'ArrowUp':
        case 'ArrowLeft':
        case 'PageUp':
          stepLine(-1);
          break;
        case ']':
          jumpChapter(1);
          break;
        case '[':
          jumpChapter(-1);
          break;
        case '=':
          nudgeWpm(5);
          break;
        case '-':
          nudgeWpm(-5);
          break;
        case '+':
          nudgeFont(2);
          break;
        case '_':
          nudgeFont(-2);
          break;
        case 'b':
        case 'B':
          handleBookmarkCurrentLine();
          break;
        case 'r':
        case 'R':
          handleMarkRetake();
          break;
        case 'g':
        case 'G':
          handleMarkGoldenTake();
          break;
        case 'e':
        case 'E':
          if (currentLine) beginInlineEdit(currentLine.index, currentLine.raw);
          break;
        case '/':
          setShowSearchBar((v) => !v);
          break;
        case 's':
        case 'S':
          cycleRedlineMode();
          break;
        case 'v':
        case 'V':
          setVoiceActive((value) => !value);
          break;
        case 'f':
        case 'F':
          updateSetting('focusLines', !settings.focusLines);
          break;
        case 'm':
        case 'M':
          updateSetting('mirrorX', !settings.mirrorX);
          break;
        case 't':
        case 'T':
          toggleTransparent();
          break;
        case 'p':
        case 'P':
          togglePopOut();
          break;
        case '?':
          setShowShortcuts((value) => !value);
          break;
        default: {
          const toolIndex = '123456'.indexOf(e.key);
          if (!tools || !e.key) return;
          if (toolIndex >= 0) sendTool({ type: 'select', tool: RECORDING_TOOLS[toolIndex]!.id });
          else if (e.key === '0') sendTool({ type: 'reset-zoom' });
          else if (e.key === 'u' || e.key === 'U') sendTool({ type: 'undo' });
          else if (e.key === 'y' || e.key === 'Y') sendTool({ type: 'redo' });
          else if (e.key === 'x' || e.key === 'X') sendTool({ type: 'clear' });
          else return;
        }
      }
      e.preventDefault();
    };
    hostWindow.addEventListener('keydown', onKeyDown);
    return () => hostWindow.removeEventListener('keydown', onKeyDown);
  }, [
    beginInlineEdit,
    capture.status,
    closeTopLayer,
    currentLine,
    cycleRedlineMode,
    handleBookmarkCurrentLine,
    handleMarkGoldenTake,
    handleMarkRetake,
    host,
    hostWindow,
    jumpChapter,
    nudgeFont,
    nudgeWpm,
    pauseRecording,
    recordingToolsEnabled,
    requestClose,
    resumeRecording,
    sendTool,
    settings.focusLines,
    settings.mirrorX,
    startRecording,
    stepLine,
    stopRecording,
    togglePlayback,
    togglePopOut,
    toggleTransparent,
    tools,
    updateSetting,
  ]);

  // Elapsed timer
  useEffect(() => {
    if (!isPlaying) return;
    const t = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [isPlaying]);

  // Keep the screen awake while reading.
  useEffect(() => {
    if (!isPlaying) return;
    const wakeLock = (
      navigator as Navigator & {
        wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> };
      }
    ).wakeLock;
    if (!wakeLock) return;
    let sentinel: { release(): Promise<void> } | null = null;
    let cancelled = false;
    wakeLock
      .request('screen')
      .then((lock) => {
        if (cancelled) void lock.release().catch(() => undefined);
        else sentinel = lock;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      void sentinel?.release().catch(() => undefined);
    };
  }, [isPlaying]);

  // Web Speech API live voice-tracking engine + filler word detector
  useEffect(() => {
    const shouldListen =
      voiceActive || (isPlaying && settings.mode === 'Voice Follow (Web Speech)');
    if (!shouldListen || typeof window === 'undefined') return;

    const SpeechRec = speechRecognitionCtor();
    if (!SpeechRec) {
      setVoiceStatus('Web Speech API unavailable — using Auto WPM');
      return;
    }

    const recognition = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onstart: (() => void) | null;
      onresult:
        | ((ev: {
            resultIndex: number;
            results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
          }) => void)
        | null;
      onerror: ((ev: { error?: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const toWords = (text: string) =>
      text
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter(Boolean);
    let disposed = false;
    let blocked = false;
    let restarts = 0;
    let startedAt = 0;
    let restartTimer: number | null = null;
    // Interim results repeat on every event, so only final ones are tallied, each once.
    const talliedFinals = new Set<number>();
    const listen = () => {
      talliedFinals.clear();
      startedAt = Date.now();
      try {
        recognition.start();
      } catch {
        // Ignore start race
      }
    };
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.onstart = () => setVoiceStatus('Listening to voice...');
    recognition.onresult = (event) => {
      restarts = 0;
      let spoken = '';
      const finalWords: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript || '';
        spoken += text;
        if (result?.isFinal && !talliedFinals.has(i)) {
          talliedFinals.add(i);
          finalWords.push(...toWords(text));
        }
      }
      if (settings.fillerDetector) {
        const fillersHit = finalWords.filter((w) => FILLER_WORDS.has(w)).length;
        if (fillersHit > 0) setFillerCount((c) => c + fillersHit);
      }
      if (finalWords.length > 0) setSpokenWordTally((c) => c + finalWords.length);

      const rawWords = toWords(spoken);
      const tokens = rawWords.filter((w) => w.length > 2);
      if (tokens.length === 0) return;

      // Match spoken tokens against current and next 4 visible speech lines
      const curPos = Math.max(
        0,
        visibleLines.findIndex((l) => l.index === activeLineIdxRef.current),
      );
      const windowSlice = visibleLines.slice(curPos, curPos + 5);
      for (const candidate of windowSlice) {
        const lineWords = resolveRedlineText(
          candidate.text,
          redlineMode === 'original' ? 'original' : 'replacement',
        )
          .toLowerCase()
          .replace(/[^\w\s]/g, '')
          .split(/\s+/)
          .filter(Boolean);
        let matchHits = 0;
        let lastMatchedWordIdx = 0;
        for (const t of tokens.slice(-6)) {
          const foundIdx = lineWords.findIndex((lw) => lw === t || lw.startsWith(t));
          if (foundIdx !== -1) {
            matchHits += 1;
            lastMatchedWordIdx = Math.max(lastMatchedWordIdx, foundIdx);
          }
        }
        if (matchHits >= 2) {
          activeLineIdxRef.current = candidate.index;
          activeWordIdxRef.current = lastMatchedWordIdx;
          setActiveLineIdx(candidate.index);
          setActiveWordIdx(lastMatchedWordIdx);
          break;
        }
      }
    };
    recognition.onerror = (event) => {
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') blocked = true;
      setVoiceStatus('Mic paused');
    };
    // Chrome ends continuous recognition after silence or a network blip; keep following.
    recognition.onend = () => {
      if (disposed) return;
      if (Date.now() - startedAt > 10_000) restarts = 0;
      if (blocked || restarts >= 5) {
        setVoiceStatus('Mic paused');
        return;
      }
      restarts += 1;
      restartTimer = window.setTimeout(listen, Math.min(4000, 250 * 2 ** (restarts - 1)));
    };

    listen();
    return () => {
      disposed = true;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      try {
        recognition.stop();
      } catch {
        // Ignore stop race
      }
    };
  }, [voiceActive, isPlaying, redlineMode, settings.fillerDetector, settings.mode, visibleLines]);

  // Keep active line scrolled to eye-line band
  useEffect(() => {
    const node = lineRefs.current.get(activeLineIdx);
    const container = scrollContainerRef.current;
    if (!node || !container) return;
    const targetTop = node.offsetTop - container.clientHeight * (settings.eyeLinePercent / 100);
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: isPlaying ? 'smooth' : 'auto',
    });
  }, [activeLineIdx, settings.eyeLinePercent, isPlaying, host]);

  const jumpToBookmark = (direction: 'prev' | 'next') => {
    const bms = [...(script.bookmarks ?? [])].sort((a, b) => a.lineIndex - b.lineIndex);
    if (bms.length === 0) return;
    const target =
      direction === 'next'
        ? (bms.find((b) => b.lineIndex > activeLineIdx) ?? bms[0])
        : ([...bms].reverse().find((b) => b.lineIndex < activeLineIdx) ?? bms[bms.length - 1]);
    if (target) jumpTo(target.lineIndex);
  };

  // A pop-out copies to its own clipboard: the page is not focused while the pop-out is.
  const writeClipboard = async (text: string) => {
    const clipboard = hostWindow.navigator.clipboard;
    if (!clipboard?.writeText) throw new Error('Clipboard unavailable');
    await clipboard.writeText(text);
  };

  const downloadTextFile = (
    filename: string,
    content: string,
    mime = 'text/plain;charset=utf-8',
  ): boolean => {
    try {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      try {
        a.click();
        return true;
      } finally {
        a.remove();
        // Revoking in the same task can cancel the download in Firefox and Safari.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      return false;
    }
  };

  const handleCopySpoken = async () => {
    try {
      await writeClipboard(
        formatTranscriptForCopy(
          script,
          { ...activeVersion, transcript: effectiveTranscript },
          'spoken',
        ),
      );
      showNotice('Copied clean spoken script');
    } catch {
      showNotice('Copy unavailable');
    }
  };

  const handleExportSrt = async () => {
    const srt = formatTranscriptAsSrt(effectiveTranscript, settings.wpm);
    const downloaded = downloadTextFile(`${script.id || 'script'}.srt`, srt);
    try {
      await writeClipboard(srt);
      showNotice(downloaded ? 'Exported & copied .SRT subtitles' : 'Copied .SRT subtitles');
    } catch {
      showNotice(downloaded ? 'Downloaded .SRT subtitles' : 'Could not export .SRT subtitles');
    }
  };

  const handleExportVtt = async () => {
    const vtt = formatTranscriptAsVtt(effectiveTranscript, settings.wpm);
    const downloaded = downloadTextFile(
      `${script.id || 'script'}.vtt`,
      vtt,
      'text/vtt;charset=utf-8',
    );
    try {
      await writeClipboard(vtt);
      showNotice(downloaded ? 'Exported & copied .VTT captions' : 'Copied .VTT captions');
    } catch {
      showNotice(downloaded ? 'Downloaded .VTT captions' : 'Could not export .VTT captions');
    }
  };

  const handleCopyChapters = async () => {
    const text = formatYouTubeChapters(effectiveTranscript, settings.wpm);
    try {
      await writeClipboard(text);
      showNotice('YouTube chapters copied');
    } catch {
      showNotice('Copy unavailable');
    }
  };

  const handleCopyRetakes = async () => {
    const log = [
      `${script.title} · ${activeVersion.versionLabel} · Retake log`,
      ...retakes.map(
        (entry, index) =>
          `${index + 1}. ${entry.time} · Line ${entry.lineIndex + 1} · ${entry.text}`,
      ),
    ].join('\n');
    try {
      await writeClipboard(log);
      showNotice('Retake log copied');
    } catch {
      showNotice('Copy unavailable');
    }
  };

  const toggleDrawer = (drawer: 'settings' | 'bookmarks' | 'retakes' | 'audit') => {
    setShowSettingsDrawer((open) => drawer === 'settings' && !open);
    setShowBookmarksDrawer((open) => drawer === 'bookmarks' && !open);
    setShowRetakesDrawer((open) => drawer === 'retakes' && !open);
    setShowAuditDrawer((open) => drawer === 'audit' && !open);
  };

  const colorIndex = Math.max(
    0,
    (HIGHLIGHT_COLORS as readonly string[]).indexOf(tools?.color ?? ''),
  );
  const showResume =
    resumeLine !== null &&
    resumeLine < allLines.length &&
    !isPlaying &&
    elapsedSeconds === 0 &&
    activeLineIdx === initialLineIndex;
  const layoutMode = host ? 'pip' : embedded ? 'embedded' : settings.windowMode;

  const focusRadius = Math.floor(((settings.focusWindowSize ?? 3) - 1) / 2);

  const transformStyle: CSSProperties = {
    transform:
      `${settings.mirrorX ? 'scaleX(-1)' : ''} ${settings.mirrorY ? 'scaleY(-1)' : ''}`.trim() ||
      undefined,
    fontSize: compactControls
      ? `min(${settings.fontSize}px, 5.4cqi)`
      : `min(${settings.fontSize}px, 8vw)`,
    lineHeight: settings.lineHeight,
    textTransform: settings.uppercase ? 'uppercase' : 'none',
    fontFamily: FONT_FAMILY_MAP[settings.fontFamily ?? 'sans'],
    fontWeight: FONT_WEIGHT_MAP[settings.fontWeight ?? 'medium'],
    letterSpacing: LETTER_SPACING_MAP[settings.letterSpacing ?? 'normal'],
    textAlign: settings.textAlign ?? 'left',
  };

  const prompter = (
    <div
      className={`yt-teleprompter-backdrop mode-${layoutMode} ${cleanView ? 'is-clean' : ''} ${compactControls ? 'compact-controls' : ''}`}
      data-testid="yt-teleprompter-modal"
      data-script-id={script.id}
      role="dialog"
      aria-label="LinearBits Studio Teleprompter"
    >
      <div
        className={`yt-teleprompter-window mode-${layoutMode} theme-${settings.theme} ${
          cleanView ? 'is-clean' : ''
        } ${settings.autoHideControlsOnPlay && isPlaying ? 'is-auto-hide-chrome' : ''}`}
        style={
          {
            '--tp-surface-opacity': settings.surfaceOpacity / 100,
            '--tp-glass-blur': `${settings.glassBlurPx ?? 14}px`,
          } as CSSProperties
        }
        data-recording-tools-ignore=""
      >
        {/* Camera Lens Eye-Target Beacon */}
        {settings.cameraTargetPosition && settings.cameraTargetPosition !== 'off' && !cleanView ? (
          <div
            className={`yt-tp-camera-bullseye pos-${settings.cameraTargetPosition}`}
            data-testid="tp-camera-bullseye"
            title="Look right here to maintain eye contact with your camera lens"
          >
            <span className="yt-tp-camera-ring" />
            <span className="yt-tp-camera-label">LENS</span>
          </div>
        ) : null}

        <header className="yt-tp-bar" hidden={cleanView}>
          <div className="yt-tp-bar-group is-transport">
            <button
              type="button"
              className={`yt-tp-play-btn ${isPlaying ? 'is-playing' : ''}`}
              onClick={togglePlayback}
              aria-label={
                isPlaying
                  ? 'Pause Teleprompter'
                  : countdown !== null
                    ? 'Cancel count-in'
                    : 'Play Teleprompter'
              }
              title="Play / pause · Space"
            >
              {isPlaying || countdown !== null ? <Pause size={14} /> : <Play size={14} />}
              <span className="yt-tp-label">
                {isPlaying ? 'Pause' : countdown !== null ? 'Cancel' : 'Start'}
              </span>
            </button>
            <button
              type="button"
              className="yt-tp-icon-btn"
              onClick={resetPrompter}
              title="Back to the top"
              aria-label="Reset teleprompter"
            >
              <RotateCcw size={13} />
            </button>
            <span
              className={`yt-tp-clock ${isOvertime ? 'is-overtime' : ''}`}
              aria-label="Elapsed recording time"
              title={`Script runs ${clock(totalSeconds)} at ${settings.wpm} WPM`}
            >
              {clock(elapsedSeconds)}
              <small>−{clock(remainingSeconds)}</small>
            </span>
            {pace ? (
              <span
                className={`yt-tp-pace is-${pace.tone}`}
                title={
                  pace.tone === 'on'
                    ? 'Reading at the script pace'
                    : pace.tone === 'behind'
                      ? 'Behind the script pace'
                      : 'Ahead of the script pace'
                }
                data-testid="tp-pace"
              >
                {pace.label}
              </span>
            ) : null}
            {liveRollingWpm ? (
              <span
                className="yt-tp-speedometer"
                title="Live rolling speaking speed"
                data-testid="tp-live-wpm"
              >
                {liveRollingWpm} <small>live</small>
              </span>
            ) : null}
          </div>

          {tools && !compactControls ? (
            <div
              className="yt-tp-bar-group is-tools"
              role="toolbar"
              aria-label={toolTarget ? `Recording tools on ${toolTarget}` : 'Recording tools'}
              data-testid="tp-recording-tools"
            >
              {toolTarget ? (
                <span className="yt-tp-tool-target" title={`Recording tools on ${toolTarget}`}>
                  {toolTarget}
                </span>
              ) : null}
              {RECORDING_TOOLS.map((entry, index) => {
                const Icon = TOOL_ICONS[entry.id];
                const active = tools.tool === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`yt-tp-icon-btn yt-tp-tool ${active ? 'is-active' : ''}`}
                    onClick={() => sendTool({ type: 'select', tool: entry.id })}
                    aria-label={`${entry.label} tool`}
                    aria-pressed={active}
                    title={`${entry.label} · ${index + 1}${entry.key ? ` · Alt+Shift+${entry.key}` : ''}`}
                  >
                    <Icon size={14} />
                  </button>
                );
              })}
              <button
                type="button"
                className="yt-tp-icon-btn yt-tp-swatch"
                style={{ '--mark-color': HIGHLIGHT_COLORS[colorIndex] } as CSSProperties}
                onClick={() =>
                  sendTool({
                    type: 'color',
                    color: HIGHLIGHT_COLORS[(colorIndex + 1) % HIGHLIGHT_COLORS.length]!,
                  })
                }
                aria-label={`Highlight color: ${HIGHLIGHT_COLOR_NAMES[colorIndex]}`}
                title="Next highlight color"
              />
              <button
                type="button"
                className="yt-tp-icon-btn"
                onClick={() => sendTool({ type: 'undo' })}
                disabled={!tools.canUndo}
                aria-label="Undo last action"
                title="Undo last action · U or Ctrl/⌘+Z"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="yt-tp-icon-btn"
                onClick={() => sendTool({ type: 'redo' })}
                disabled={!tools.canRedo}
                aria-label="Redo last action"
                title="Redo last action · Y or Ctrl/⌘+Shift+Z"
              >
                <Redo2 size={13} />
              </button>
              {tools.zoomScale ? (
                <button
                  type="button"
                  className="yt-tp-zoom-chip"
                  onClick={() => sendTool({ type: 'reset-zoom' })}
                  aria-label="Reset zoom"
                  title="Reset zoom · 0"
                >
                  {Math.round(tools.zoomScale * 100)}%
                </button>
              ) : (
                <button
                  type="button"
                  className="yt-tp-icon-btn"
                  onClick={() => sendTool({ type: 'clear' })}
                  disabled={tools.marks === 0 && !tools.spotlight}
                  aria-label="Clear screen marks"
                  title="Clear marks and spotlight · X"
                >
                  <Scan size={13} />
                </button>
              )}
              <button
                type="button"
                className={`yt-tp-icon-btn ${showRemoteToolsDeck ? 'is-active' : ''}`}
                onClick={() => setShowRemoteToolsDeck((v) => !v)}
                aria-label="Toggle remote studio tools"
                aria-expanded={showRemoteToolsDeck}
                title="50+ Studio Tools remote deck (Boards, Shapes, Redact, Timers)"
              >
                <Layers size={13} />
              </button>
            </div>
          ) : null}

          <div className="yt-tp-bar-group is-actions">
            <div className="yt-tp-stepper" role="group" aria-label="Reading speed">
              <button
                type="button"
                onClick={() => nudgeWpm(-5)}
                aria-label="Slower"
                title="Slower · -"
              >
                <Minus size={11} />
              </button>
              <span aria-live="polite">
                {settings.wpm}
                <small>wpm</small>
              </span>
              <button
                type="button"
                onClick={() => nudgeWpm(5)}
                aria-label="Faster"
                title="Faster · ="
              >
                <Plus size={11} />
              </button>
            </div>
            {compactControls ? (
              <button
                type="button"
                className={`yt-tp-icon-btn ${showCompactActions ? 'is-active' : ''}`}
                onClick={() => setShowCompactActions((current) => !current)}
                aria-label="More teleprompter controls"
                aria-expanded={showCompactActions}
                data-testid="tp-more-controls-btn"
              >
                <MoreHorizontal size={14} />
              </button>
            ) : null}
            <div className={`yt-tp-overflow-actions ${showCompactActions ? 'is-open' : ''}`}>
              <button
                type="button"
                className={`yt-tp-icon-btn ${voiceActive ? 'is-active' : ''}`}
                onClick={() => setVoiceActive((v) => !v)}
                title={`${voiceStatus} · V`}
                aria-label={voiceActive ? 'Stop following voice' : 'Follow voice'}
                aria-pressed={voiceActive}
                data-testid="tp-voice-follow-btn"
              >
                <Mic size={13} />
                {fillerCount > 0 ? (
                  <span
                    className="yt-tp-badge is-amber"
                    title={`${fillerCount} filler words detected`}
                  >
                    {fillerCount}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className={`yt-tp-icon-btn ${showSearchBar ? 'is-active' : ''}`}
                onClick={() => setShowSearchBar((v) => !v)}
                title="Search lines · /"
                aria-label="Toggle line search"
              >
                <Search size={13} />
              </button>
              <button
                type="button"
                className="yt-tp-icon-btn"
                onClick={() => {
                  if (currentLine) beginInlineEdit(currentLine.index, currentLine.raw);
                }}
                title="Inline edit current line · E"
                aria-label="Edit current line"
              >
                <Edit3 size={13} />
              </button>
              <button
                type="button"
                className={`yt-tp-icon-btn ${showAuditDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('audit')}
                title="Audit & Speculations (strike words, replace, add comments) · S cycles view mode"
                aria-label="Toggle Audit & Speculations Drawer"
                data-testid="tp-audit-drawer-btn"
              >
                <Sparkles size={13} />
                {redlineAuditItems.length > 0 ? (
                  <span className="yt-tp-badge is-amber" data-testid="tp-audit-badge">
                    {redlineAuditItems.length}
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                className={`yt-tp-icon-btn ${showBookmarksDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('bookmarks')}
                title="Line bookmarks · B bookmarks the current line"
                aria-label="Toggle Bookmarks Drawer"
              >
                <Bookmark size={13} />
                {script.bookmarks?.length ? (
                  <span className="yt-tp-badge">{script.bookmarks.length}</span>
                ) : null}
              </button>
              <button
                type="button"
                className="yt-tp-icon-btn"
                onClick={handleMarkRetake}
                title="Mark a retake at this line · R"
                aria-label="Mark retake"
              >
                <Flag size={13} />
                {retakes.length ? (
                  <span className="yt-tp-badge is-amber">{retakes.length}</span>
                ) : null}
              </button>
              <button
                type="button"
                className="yt-tp-icon-btn"
                onClick={handleMarkGoldenTake}
                title="Star as Golden Take · G"
                aria-label="Mark golden take"
              >
                <Star size={13} />
              </button>
              {retakes.length > 0 || showRetakesDrawer ? (
                <button
                  type="button"
                  className={`yt-tp-icon-btn ${showRetakesDrawer ? 'is-active' : ''}`}
                  onClick={() => toggleDrawer('retakes')}
                  title="Retake log"
                  aria-label="Toggle retake log"
                >
                  <ListTree size={13} />
                </button>
              ) : null}
              <button
                type="button"
                className={`yt-tp-icon-btn ${settings.theme === 'transparent' ? 'is-active' : ''}`}
                onClick={toggleTransparent}
                aria-label="Toggle transparent mode"
                aria-pressed={settings.theme === 'transparent'}
                title="Transparent mode · T"
              >
                <Contrast size={13} />
              </button>
              <button
                type="button"
                className={`yt-tp-icon-btn ${showSettingsDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('settings')}
                title="Display & studio settings (50+ features)"
                aria-label="Teleprompter settings"
              >
                <Sliders size={13} />
              </button>
            </div>
            <span className="yt-tp-sep" aria-hidden="true" />
            {pipHost ? null : (
              <button
                type="button"
                className={`yt-tp-icon-btn ${host ? 'is-active' : ''}`}
                onClick={togglePopOut}
                disabled={!host && support !== 'ready'}
                title={
                  host
                    ? 'Dock back into the page · P'
                    : support === 'ready'
                      ? 'Pop out: always on top, left out of tab and window shares · P'
                      : (popOutFailureMessage(
                          support === 'embedded' ? 'embedded' : 'unsupported',
                        ) ?? '')
                }
                aria-label={host ? 'Dock teleprompter into the page' : 'Pop out always on top'}
                aria-pressed={Boolean(host)}
                data-testid="tp-pop-out-btn"
              >
                <PictureInPicture2 size={13} />
              </button>
            )}
            <button
              type="button"
              className="yt-tp-icon-btn"
              onClick={() => setCleanView(true)}
              title="Clean view — hide every control (Alt+Shift+P restores)"
              aria-label="Clean teleprompter view"
              data-testid="tp-clean-view-btn"
            >
              <EyeOff size={13} />
            </button>
            <button
              type="button"
              className="yt-tp-icon-btn"
              onClick={requestClose}
              title="Close · Esc"
              aria-label="Close Teleprompter"
            >
              <X size={14} />
            </button>
          </div>
        </header>

        {/* Remote Studio Tools Popover Deck inside Teleprompter */}
        {tools && showRemoteToolsDeck && !cleanView ? (
          <div
            className="yt-tp-remote-deck"
            role="region"
            aria-label="Remote studio tools deck"
            data-testid="tp-remote-tools-deck"
          >
            <div className="yt-tp-drawer-row">
              <div className="yt-tp-seg">
                <span>Draw</span>
                {(
                  [
                    ['pen', 'Pen'],
                    ['vanish', 'Vanish'],
                    ['arrow', 'Arrow'],
                    ['rect', 'Box'],
                    ['step', 'Step ①'],
                    ['stamp', 'Stamp'],
                    ['blur', 'Blur'],
                    ['zap', 'Zap'],
                  ] as const
                ).map(([toolId, label]) => (
                  <button
                    key={toolId}
                    type="button"
                    className={`yt-tp-chip ${tools.tool === toolId ? 'is-active' : ''}`}
                    onClick={() => sendTool({ type: 'select', tool: toolId })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="yt-tp-seg">
                <span>Board</span>
                {(
                  [
                    ['off', 'Off'],
                    ['blackboard', 'Chalk'],
                    ['whiteboard', 'White'],
                    ['blueprint', 'Blueprint'],
                    ['split-board', 'Split 45%'],
                  ] as const
                ).map(([bm, label]) => (
                  <button
                    key={bm}
                    type="button"
                    className={`yt-tp-chip ${(tools.boardMode ?? 'off') === bm ? 'is-active' : ''}`}
                    onClick={() => sendTool({ type: 'board-mode', board: bm })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="yt-tp-seg">
                <span>Stage</span>
                <button
                  type="button"
                  className={`yt-tp-chip ${tools.lowerThird ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'toggle-lower-third' })}
                >
                  Lower-Third
                </button>
                <button
                  type="button"
                  className={`yt-tp-chip ${tools.complexityBadge ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'toggle-complexity-badge' })}
                >
                  Big-O Pill
                </button>
                <button
                  type="button"
                  className={`yt-tp-chip ${tools.readingGuide ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'toggle-reading-guide' })}
                >
                  Guide Bar
                </button>
                <button
                  type="button"
                  className={`yt-tp-chip ${tools.keystrokeHud ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'toggle-keystroke-hud' })}
                >
                  Keys HUD
                </button>
                <button
                  type="button"
                  className={`yt-tp-chip ${(tools.autoRedactedCount ?? 0) > 0 ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'auto-redact-secrets' })}
                >
                  Auto-Redact
                </button>
                <button
                  type="button"
                  className={`yt-tp-chip ${tools.timerRunning ? 'is-active' : ''}`}
                  onClick={() => sendTool({ type: 'timer-action', action: 'preset', seconds: 300 })}
                >
                  5m Timer
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Quick Search Bar */}
        {showSearchBar && !cleanView ? (
          <div className="yt-tp-search-bar" data-testid="tp-search-bar">
            <Search size={13} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to line containing text..."
              aria-label="Search teleprompter lines"
            />
            {searchMatches.slice(0, 5).map((match) => (
              <button
                key={match.index}
                type="button"
                className="yt-tp-chip"
                onClick={() => {
                  jumpTo(match.index);
                  setShowSearchBar(false);
                }}
              >
                L{match.index + 1}: {match.text.slice(0, 28)}
              </button>
            ))}
            <button
              type="button"
              className="yt-tp-icon-btn"
              onClick={() => setShowSearchBar(false)}
              aria-label="Close line search"
            >
              <X size={12} />
            </button>
          </div>
        ) : null}

        <div className="yt-tp-rail" hidden={cleanView} data-testid="tp-progress-rail">
          <div className="yt-tp-rail-fill" style={{ width: `${progress * 100}%` }} />
          {chapters.map((chapter) => (
            <button
              key={chapter.index}
              type="button"
              className={`yt-tp-rail-tick ${currentChapter?.index === chapter.index ? 'is-current' : ''}`}
              style={{
                left: `${totalSeconds > 0 ? (chapter.cumulativeSeconds / totalSeconds) * 100 : 0}%`,
              }}
              onClick={() => jumpTo(chapter.index)}
              aria-label={`Jump to ${chapter.text}`}
              title={`${chapter.cumulativeTimestamp} · ${chapter.text}`}
            />
          ))}
          {settings.showSubChapterMinimap
            ? allLines
                .filter((l) => l.kind !== 'speech' && l.kind !== 'chapter')
                .map((cueLine) => (
                  <span
                    key={`cue-tick-${cueLine.index}`}
                    className={`yt-tp-rail-cue-dot is-${cueLine.kind}`}
                    style={{
                      left: `${
                        totalSeconds > 0 ? (cueLine.cumulativeSeconds / totalSeconds) * 100 : 0
                      }%`,
                    }}
                    title={`${cueLine.cumulativeTimestamp} · ${cueLine.text}`}
                  />
                ))
            : null}
        </div>

        {showObsTestBanner && !cleanView ? (
          <div className="yt-tp-obs-test-banner" data-testid="tp-obs-test-banner">
            CAPTURE TEST — this banner must NOT appear in your OBS or screen-share preview.
          </div>
        ) : null}

        <div className="yt-tp-body">
          {(showSettingsDrawer || showBookmarksDrawer || showRetakesDrawer || showAuditDrawer) &&
          !cleanView ? (
            <div
              className="yt-tp-unified-drawer-tabs"
              role="navigation"
              aria-label="Teleprompter studio drawer sections"
              data-testid="tp-unified-drawer-tabs"
            >
              <button
                type="button"
                className={`yt-tp-unified-tab ${showSettingsDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('settings')}
              >
                <Sliders size={12} /> Studio Deck
              </button>
              <button
                type="button"
                className={`yt-tp-unified-tab ${showAuditDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('audit')}
              >
                <Sparkles size={12} /> Redlines ({redlineAuditItems.length})
              </button>
              <button
                type="button"
                className={`yt-tp-unified-tab ${showBookmarksDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('bookmarks')}
              >
                <Bookmark size={12} /> Bookmarks ({script.bookmarks?.length ?? 0})
              </button>
              <button
                type="button"
                className={`yt-tp-unified-tab ${showRetakesDrawer ? 'is-active' : ''}`}
                onClick={() => toggleDrawer('retakes')}
              >
                <ListTree size={12} /> Retakes ({retakes.length})
              </button>
            </div>
          ) : null}
          {showSettingsDrawer && !cleanView ? (
            <TeleprompterStudioDeck
              settings={settings}
              settingsTab={settingsTab}
              onSelectSettingsTab={setSettingsTab}
              activeVersion={activeVersion}
              versions={script.versions}
              hasHost={Boolean(host)}
              activeLineIdx={activeLineIdx}
              currentLine={currentLine}
              captureRecordingLocked={capture.status !== 'idle' && capture.status !== 'ready'}
              takeNumber={takeNumber}
              fillerCount={fillerCount}
              showObsTestBanner={showObsTestBanner}
              onSwitchVersion={(versionId) => {
                onSwitchVersion(versionId);
                setIsPlaying(false);
                setCountdown(null);
                jumpTo(0);
                setShowRetakesDrawer(false);
              }}
              onUpdateSetting={updateSetting}
              onSetOpaqueTheme={(theme) => {
                opaqueThemeRef.current = theme;
              }}
              onTapTempo={handleTapTempo}
              onAutoFitTargetDuration={handleAutoFitTargetDuration}
              onTriggerSlateFlash={triggerSlateFlash}
              onNextTake={() => setTakeNumber((n) => n + 1)}
              onMarkGoldenTake={handleMarkGoldenTake}
              onBeginInlineEdit={beginInlineEdit}
              onResetFillers={() => setFillerCount(0)}
              onExportSrt={() => void handleExportSrt()}
              onExportVtt={() => void handleExportVtt()}
              onCopyChapters={() => void handleCopyChapters()}
              onToggleObsTestBanner={() => setShowObsTestBanner((v) => !v)}
              onCopySpoken={() => void handleCopySpoken()}
              onOpenShortcuts={() => setShowShortcuts(true)}
            />
          ) : null}

          {!cleanView && (showBookmarksDrawer || showRetakesDrawer || showAuditDrawer) ? (
            <TeleprompterReviewDrawers
              showBookmarksDrawer={showBookmarksDrawer}
              showRetakesDrawer={showRetakesDrawer}
              showAuditDrawer={showAuditDrawer}
              bookmarks={script.bookmarks ?? []}
              retakes={retakes}
              redlineAuditItems={redlineAuditItems}
              redlineMode={redlineMode}
              activeLineIdx={activeLineIdx}
              currentLine={currentLine}
              effectiveTranscript={effectiveTranscript}
              bookmarkNoteInput={bookmarkNoteInput}
              onChangeBookmarkNoteInput={setBookmarkNoteInput}
              onBookmarkCurrentLine={handleBookmarkCurrentLine}
              onJumpToBookmark={jumpToBookmark}
              onRemoveBookmark={onRemoveBookmark}
              onJumpTo={jumpTo}
              onCopyRetakes={() => void handleCopyRetakes()}
              onUpdateRedlineMode={(mode) => updateSetting('redlineMode', mode)}
              onApplyTranscriptMutation={applyTranscriptMutation}
              speculateStrikeInput={speculateStrikeInput}
              speculateReplaceInput={speculateReplaceInput}
              speculateCommentInput={speculateCommentInput}
              editingAuditItem={editingAuditItem}
              onChangeSpeculateStrikeInput={setSpeculateStrikeInput}
              onChangeSpeculateReplaceInput={setSpeculateReplaceInput}
              onChangeSpeculateCommentInput={setSpeculateCommentInput}
              onSaveDrawerSpeculation={handleSaveDrawerSpeculation}
              onStartEditAuditItem={(item) => {
                setEditingAuditItem({
                  lineIndex: item.lineIndex,
                  spanIndex: item.annotationIndex,
                });
                setSpeculateStrikeInput(item.originalText);
                setSpeculateReplaceInput(item.replacementText);
                setSpeculateCommentInput(item.comment ?? '');
              }}
              onCancelEditAuditItem={() => {
                setEditingAuditItem(null);
                setSpeculateStrikeInput('');
                setSpeculateReplaceInput('');
                setSpeculateCommentInput('');
              }}
            />
          ) : null}

          <div className="yt-tp-stage-wrapper">
            {/* Visual Clapperboard Slate Flash */}
            {showSlate ? (
              <div className="yt-tp-slate-overlay" data-testid="tp-slate-overlay">
                <div className="yt-tp-slate-card">
                  <div className="yt-tp-slate-stripes" />
                  <div className="yt-tp-slate-meta">
                    <span>LINEARBITS BROADCAST SLATE</span>
                    <strong>{script.title}</strong>
                    <div className="yt-tp-slate-grid">
                      <div>
                        <small>VERSION</small>
                        <b>{activeVersion.versionLabel}</b>
                      </div>
                      <div>
                        <small>TAKE</small>
                        <b>#{takeNumber}</b>
                      </div>
                      <div>
                        <small>PACE</small>
                        <b>{settings.wpm} WPM</b>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {countdown !== null ? (
              <div
                className="yt-tp-countdown"
                role="status"
                aria-live="assertive"
                data-testid="tp-countdown"
              >
                <span>Recording starts in</span>
                <strong>{countdown}</strong>
              </div>
            ) : null}
            {settings.showEyeLine ? (
              <div
                className={`yt-tp-eyeline-band ${settings.readingRuler ? 'is-ruler' : ''}`}
                style={{ top: `${settings.eyeLinePercent}%` }}
                aria-hidden="true"
              >
                <span className="yt-tp-eyeline-marker">EYE-LINE</span>
              </div>
            ) : null}

            <div
              ref={scrollContainerRef}
              className={`yt-tp-scroll ${settings.focusLines ? 'is-focus-lines' : ''}`}
              style={transformStyle}
              data-testid="yt-teleprompter-scroll"
            >
              <div
                className="yt-tp-lines-inner"
                style={{ maxWidth: COLUMN_WIDTH[settings.columnWidth] }}
              >
                {visibleLines.map((line, position) => {
                  const isActive = line.index === activeLineIdx;
                  const isPast = line.index < activeLineIdx;
                  const isFar =
                    activePosition >= 0 && Math.abs(position - activePosition) > focusRadius;
                  const isLoopBound =
                    line.index === settings.loopStartLine || line.index === settings.loopEndLine;
                  const lineBookmark = (script.bookmarks ?? []).find(
                    (b) =>
                      b.lineIndex === line.index &&
                      (!b.versionId || b.versionId === activeVersion.id),
                  );
                  const lineSpans = parseLineRedlineSpans(line.text);
                  let lineWordCursor = 0;

                  const renderSpokenWord = (word: string, keyPrefix: string) => {
                    const wIdx = lineWordCursor++;
                    const chunkSize = settings.phraseChunkWords ?? 1;
                    const isWordInActiveChunk =
                      isActive && wIdx >= activeWordIdx && wIdx < activeWordIdx + chunkSize;
                    const isSpoken = isActive && wIdx < activeWordIdx;

                    if (settings.showPhonetics && word === '//') {
                      return (
                        <span
                          key={`${keyPrefix}-${wIdx}`}
                          className="yt-tp-breath-mark"
                          title="Breath pause"
                        >
                          🫁{' '}
                        </span>
                      );
                    }

                    const isNumeric = settings.highlightNumbers && isNumberOrComplexityToken(word);
                    const [bionicBold, bionicRest] = settings.bionicReading
                      ? splitBionicWord(word)
                      : ['', word];

                    return (
                      <span
                        key={`${keyPrefix}-${wIdx}`}
                        className={`yt-tp-word ${
                          isWordInActiveChunk ? 'is-word-active' : isSpoken ? 'is-word-spoken' : ''
                        } ${isNumeric ? 'is-word-numeric' : ''}`}
                      >
                        {settings.bionicReading ? (
                          <>
                            <b className="yt-tp-bionic-head">{bionicBold}</b>
                            {bionicRest}{' '}
                          </>
                        ) : (
                          `${word} `
                        )}
                      </span>
                    );
                  };

                  const renderLineSpans = (spansToRender: typeof lineSpans) =>
                    spansToRender.map((span) => {
                      const spanKey = span.annotationIndex ?? span.index;
                      if (span.kind === 'text') {
                        const spanWords = (span.replacementText ?? span.text)
                          .split(/\s+/)
                          .filter(Boolean);
                        return spanWords.map((w, idx) =>
                          renderSpokenWord(w, `txt-${span.index}-${idx}`),
                        );
                      }

                      if (span.kind === 'comment') {
                        if (redlineMode !== 'speculate') return null;
                        return (
                          <span
                            key={`cmt-${span.index}`}
                            className="yt-tp-redline-comment"
                            data-testid="tp-redline-comment"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span>💬 {span.comment}</span>
                            <button
                              type="button"
                              className="yt-tp-redline-act is-accept"
                              title="Resolve comment"
                              aria-label="Resolve inline comment"
                              onClick={() =>
                                applyTranscriptMutation(
                                  acceptRedlineInTranscript(
                                    effectiveTranscript,
                                    line.index,
                                    spanKey,
                                  ),
                                  'Resolved comment',
                                )
                              }
                            >
                              ✓
                            </button>
                          </span>
                        );
                      }

                      // span.kind === 'redline'
                      if (redlineMode === 'replacement') {
                        const repWords = (span.replacementText ?? '').split(/\s+/).filter(Boolean);
                        return repWords.map((w, idx) =>
                          renderSpokenWord(w, `rep-${span.index}-${idx}`),
                        );
                      }
                      if (redlineMode === 'original') {
                        const origWords = (span.originalText ?? '').split(/\s+/).filter(Boolean);
                        return origWords.map((w, idx) =>
                          renderSpokenWord(w, `orig-${span.index}-${idx}`),
                        );
                      }

                      // Default: 'speculate' mode (shows struck original + highlighted replacement + comment + actions)
                      const repWords = (span.replacementText ?? '').split(/\s+/).filter(Boolean);
                      return (
                        <span
                          key={`redline-${span.index}`}
                          className="yt-tp-redline-group"
                          data-testid="tp-redline-group"
                        >
                          {span.originalText ? (
                            <del className="yt-tp-redline-del" data-testid="tp-redline-del">
                              {span.originalText}
                            </del>
                          ) : null}{' '}
                          {repWords.length > 0 ? (
                            <ins className="yt-tp-redline-ins" data-testid="tp-redline-ins">
                              {repWords.map((w, idx) =>
                                renderSpokenWord(w, `spec-rep-${span.index}-${idx}`),
                              )}
                            </ins>
                          ) : null}
                          {span.comment ? (
                            <span
                              className="yt-tp-redline-comment"
                              data-testid="tp-redline-comment"
                              title={span.comment}
                            >
                              💬 {span.comment}
                            </span>
                          ) : null}
                          <span
                            className="yt-tp-redline-inline-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="yt-tp-redline-act is-accept"
                              title="Accept replacement"
                              aria-label="Accept inline redline"
                              onClick={() =>
                                applyTranscriptMutation(
                                  acceptRedlineInTranscript(
                                    effectiveTranscript,
                                    line.index,
                                    spanKey,
                                  ),
                                  'Accepted speculation',
                                )
                              }
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              className="yt-tp-redline-act is-revert"
                              title="Revert to original"
                              aria-label="Revert inline redline"
                              onClick={() =>
                                applyTranscriptMutation(
                                  revertRedlineInTranscript(
                                    effectiveTranscript,
                                    line.index,
                                    spanKey,
                                  ),
                                  'Reverted to original',
                                )
                              }
                            >
                              ↺
                            </button>
                          </span>{' '}
                        </span>
                      );
                    });

                  return (
                    <div
                      key={line.index}
                      ref={(el) => {
                        if (el) lineRefs.current.set(line.index, el);
                        else lineRefs.current.delete(line.index);
                      }}
                      className={`yt-tp-line kind-${line.kind} ${isActive ? 'is-active' : ''} ${
                        isPast ? 'is-past' : ''
                      } ${isFar ? 'is-far' : ''} ${lineBookmark ? 'is-bookmarked' : ''} ${
                        isLoopBound ? 'is-loop-bound' : ''
                      }`}
                      onClick={() => jumpTo(line.index)}
                      onDoubleClick={() => beginInlineEdit(line.index, line.raw)}
                    >
                      <div className="yt-tp-line-gutter">
                        <span className="yt-tp-line-time">{line.cumulativeTimestamp}</span>
                        {lineBookmark ? (
                          <span
                            className="yt-tp-line-bm-badge"
                            title={lineBookmark.note || 'Bookmarked line'}
                          >
                            <Bookmark size={10} />
                          </span>
                        ) : null}
                        {isLoopBound ? (
                          <span className="yt-tp-line-loop-badge" title="Loop boundary">
                            <Repeat size={10} />
                          </span>
                        ) : null}
                      </div>

                      {editingLineIdx === line.index ? (
                        <div
                          className="yt-tp-inline-editor-stack"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="yt-tp-inline-editor">
                            <input
                              type="text"
                              value={editingLineText}
                              onChange={(e) => setEditingLineText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineEdit();
                                else if (e.key === 'Escape') setEditingLineIdx(null);
                              }}
                              aria-label="Edit teleprompter line text"
                            />
                            <button
                              type="button"
                              className="yt-tp-btn is-accent"
                              onClick={commitInlineEdit}
                              aria-label="Save edited line"
                            >
                              <Check size={12} /> Save
                            </button>
                            <button
                              type="button"
                              className="yt-tp-btn"
                              onClick={() => setEditingLineIdx(null)}
                              aria-label="Cancel line edit"
                            >
                              Cancel
                            </button>
                          </div>
                          <div className="yt-tp-inline-redline-bar">
                            <input
                              type="text"
                              value={inlineStrikeText}
                              onChange={(e) => setInlineStrikeText(e.target.value)}
                              placeholder="Strike words..."
                              aria-label="Inline strike words"
                            />
                            <input
                              type="text"
                              value={inlineReplaceText}
                              onChange={(e) => setInlineReplaceText(e.target.value)}
                              placeholder="Replace with..."
                              aria-label="Inline replacement words"
                            />
                            <input
                              type="text"
                              value={inlineCommentText}
                              onChange={(e) => setInlineCommentText(e.target.value)}
                              placeholder="Audit comment..."
                              aria-label="Inline audit comment"
                            />
                            <button
                              type="button"
                              className="yt-tp-btn"
                              onClick={handleInsertInlineRedline}
                              data-testid="tp-inline-add-redline-btn"
                            >
                              + Strike / Comment
                            </button>
                          </div>
                        </div>
                      ) : line.kind === 'chapter' ? (
                        <div className="yt-tp-chapter-banner">
                          {lineSpans.some((s) => s.kind !== 'text')
                            ? renderLineSpans(lineSpans)
                            : line.text}
                        </div>
                      ) : line.kind.startsWith('cue-') ? (
                        <div className="yt-tp-cue-pill">
                          <strong>[{line.cueTag ?? 'CUE'}]</strong>
                          {line.cueBody && line.cueBody !== line.cueTag ? (
                            <>
                              {' '}
                              {parseLineRedlineSpans(line.cueBody).some((s) => s.kind !== 'text')
                                ? renderLineSpans(parseLineRedlineSpans(line.cueBody))
                                : line.cueBody}
                            </>
                          ) : null}
                        </div>
                      ) : (
                        <p className="yt-tp-spoken-text">{renderLineSpans(lineSpans)}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {showShortcuts && !cleanView ? (
              <div
                className="yt-tp-shortcuts"
                role="dialog"
                aria-label="Teleprompter shortcuts"
                data-testid="tp-shortcuts"
              >
                <div className="yt-tp-shortcuts-head">
                  <strong>Shortcuts</strong>
                  <button
                    type="button"
                    className="yt-tp-icon-btn"
                    onClick={() => setShowShortcuts(false)}
                    aria-label="Close shortcuts"
                  >
                    <X size={13} />
                  </button>
                </div>
                <dl>
                  {SHORTCUTS.map(([keys, label]) => (
                    <div key={keys}>
                      <dt>
                        <kbd>{keys}</kbd>
                      </dt>
                      <dd>{label}</dd>
                    </div>
                  ))}
                </dl>
                <p>
                  Popped out, the prompter floats above every app and stays out of tab and window
                  shares; a whole-screen share still sees it. Tools draw on the studio tab, so share
                  that tab.
                </p>
              </div>
            ) : null}

            {notice || capture.error ? (
              <div className="yt-tp-notice" role="status">
                {notice || capture.error}
              </div>
            ) : null}
          </div>
        </div>

        <footer className="yt-tp-footer" hidden={cleanView}>
          <span className="yt-tp-footer-next">
            <span className="yt-tp-footer-label">Next</span>
            <strong>
              {upcomingCue
                ? `${upcomingCue.cumulativeTimestamp} ${upcomingCue.text}`
                : 'End of script'}
            </strong>
          </span>
          <div className="yt-tp-capture" role="group" aria-label="Screen recorder">
            {capture.status === 'idle' || capture.status === 'ready' ? (
              <>
                <button
                  type="button"
                  className="yt-tp-capture-record"
                  onClick={() => void startRecording()}
                  disabled={!capture.supported}
                  aria-label="Record Chrome screen"
                  title={
                    !capture.supported
                      ? 'Screen recording is unavailable in this browser'
                      : host
                        ? 'Choose a Chrome tab or window to keep the prompter out of the recording'
                        : 'Pop out first to keep the prompter out of the recording'
                  }
                >
                  <span className="yt-tp-capture-dot" /> Record
                </button>
                <button
                  type="button"
                  className={`yt-tp-footer-keys ${settings.recordMic ? 'is-active' : ''}`}
                  onClick={() => updateSetting('recordMic', !settings.recordMic)}
                  aria-label="Include microphone in recording"
                  aria-pressed={settings.recordMic}
                  title={settings.recordMic ? 'Microphone included' : 'Include microphone audio'}
                >
                  <Mic size={11} />
                </button>
                {capture.hasClip ? (
                  <>
                    <button
                      type="button"
                      className="yt-tp-footer-keys"
                      onClick={capture.download}
                      aria-label="Save recording again"
                      title="Save the last recording again"
                    >
                      <Download size={11} />
                    </button>
                    <button
                      type="button"
                      className="yt-tp-footer-keys"
                      onClick={capture.dismissClip}
                      aria-label="Clear saved take"
                      title="Saved it — clear the take from memory"
                    >
                      <X size={11} />
                    </button>
                  </>
                ) : null}
              </>
            ) : capture.status === 'choosing' || capture.status === 'saving' ? (
              <span className="yt-tp-capture-state" role="status">
                {capture.status === 'choosing' ? 'Choosing…' : 'Saving…'}
              </span>
            ) : (
              <>
                <span
                  className={`yt-tp-capture-timer ${capture.status === 'paused' ? 'is-paused' : ''}`}
                  role="status"
                  title={
                    capture.surface === 'monitor'
                      ? 'Whole-screen capture includes the prompter'
                      : 'Recording locally'
                  }
                >
                  <span className="yt-tp-capture-dot" /> {clock(capture.elapsed)}
                </span>
                <button
                  type="button"
                  className="yt-tp-footer-keys"
                  onClick={capture.status === 'paused' ? resumeRecording : pauseRecording}
                  aria-label={capture.status === 'paused' ? 'Resume recording' : 'Pause recording'}
                  title="Pause / resume · Alt+Shift+J"
                >
                  {capture.status === 'paused' ? <Play size={11} /> : <Pause size={11} />}
                </button>
                <button
                  type="button"
                  className="yt-tp-footer-keys"
                  onClick={stopRecording}
                  aria-label="Stop and save recording"
                  title="Stop and save · Alt+Shift+K"
                >
                  <Square size={10} />
                </button>
                {capture.surface === 'monitor' ? (
                  <span
                    className="yt-tp-capture-warning"
                    title="Whole-screen capture includes the floating prompter"
                  >
                    Prompt visible
                  </span>
                ) : null}
              </>
            )}
          </div>
          {currentChapter ? (
            <span className="yt-tp-footer-chapter" title={currentChapter.text}>
              {currentChapter.text}
            </span>
          ) : null}
          <span className="yt-tp-footer-meta">
            Line {activeLineIdx + 1}/{allLines.length}
          </span>
          {showResume && resumeLine !== null ? (
            <button
              type="button"
              className="yt-tp-resume"
              onClick={() => jumpTo(resumeLine)}
              data-testid="tp-resume-btn"
              title="Pick up where the last take stopped"
            >
              <History size={11} />
              Resume line {resumeLine + 1}
            </button>
          ) : null}
          <button
            type="button"
            className={`yt-tp-footer-keys ${settings.bionicReading ? 'is-active' : ''}`}
            onClick={() => updateSetting('bionicReading', !settings.bionicReading)}
            aria-label="Toggle bionic reading"
            aria-pressed={Boolean(settings.bionicReading)}
            title="Toggle Bionic Reading word stems"
          >
            <Wand2 size={11} />
          </button>
          <button
            type="button"
            className={`yt-tp-footer-keys ${settings.focusLines ? 'is-active' : ''}`}
            onClick={() => updateSetting('focusLines', !settings.focusLines)}
            aria-label="Focus lines"
            aria-pressed={settings.focusLines}
            title="Dim all but the lines around the eye-line · F"
          >
            <AlignCenter size={11} />
          </button>
          <button
            type="button"
            className="yt-tp-footer-keys"
            onClick={() => setShowShortcuts((value) => !value)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts · ?"
          >
            <Keyboard size={11} />
          </button>
        </footer>
        {cleanView ? (
          <span className="sr-only">Clean view active. Press Alt+Shift+P to restore controls.</span>
        ) : null}
      </div>
    </div>
  );

  if (embedded && !host) {
    return prompter;
  }
  // In the page it sits on <body> so the recording zoom (which transforms #root) leaves it alone.
  if (!host) return createPortal(prompter, document.body);
  // The pop-out has no studio ancestor, so it brings its own token scope.
  return createPortal(
    <div className="yt-studio-shell yt-tp-pip-shell">{prompter}</div>,
    host.mount,
  );
}
