import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";

import "./App.css";
import { uploadAudio, uploadImage, uploadPdf } from "./cloudinary";
import { auth } from "./firebase";
import adarnaBanner from "./assets/adarna_banner.webp";
import adarnaLogo from "./assets/logo1.svg";
import { getUsage, usageLimits } from "./usage";
import {
  COLLECTIONS,
  createAdminLog,
  createAnnouncement,
  createChapter,
  createMaterial,
  createQuiz,
  createWord,
  createWordsBatch,
  deleteAnnouncement,
  deleteChapter,
  deleteMaterial,
  deleteProgressRecord,
  deleteQuiz,
  deleteWord,
  listProgressRecords,
  listDocuments,
  listAdminLogs,
  updateAnnouncement,
  updateChapter,
  updateMaterial,
  updateQuiz,
  updateWord,
} from "./firestoreService";

const WORD_DEFAULTS = {
  id: "",
  term: "",
  definition: "",
  kabanata: "",
  part_of_speech: "",
  synonyms: "",
  antonyms: "",
  sample_sentence: "",
  image_path: "",
  image_url: "",
  audio_url: "",
  is_saved: false,
};

const QUIZ_DEFAULTS = {
  id: "",
  name: "",
  mode: "multipleChoice",
  source: "freestyle",
  instructions: "",
  group_type: "individual",
  kabanata_number: "",
  part_number: "1",
  questions: "",
  is_locked: false,
};

const ANNOUNCEMENT_DEFAULTS = {
  title: "",
  body: "",
  type: "info",
};

const PART_OF_SPEECH_OPTIONS = [
  "Pangngalan",
  "Pandiwa",
  "Pang-uri",
  "Pang-abay",
  "Panghalip",
  "Pang-ukol",
  "Pangatnig",
  "Pang-angkop",
  "Pantukoy",
];

const CHAPTER_DEFAULTS = {
  number: "",
  title: "",
  description: "",
  image_url: "",
};

const MATERIAL_DEFAULTS = {
  id: "",
  title: "",
  description: "",
  file_url: "",
  file_name: "",
};

const QUIZ_MODES = [
  ["multipleChoice", "Maraming Pagpipilian"],
  ["identification", "Pagtukoy"],
  ["fillInTheBlank", "Punan ang Patlang"],
  ["flashcards", "Mga Kard ng Salita"],
];

const QUIZ_SOURCES = [
  ["freestyle", "Manu-manong Salita"],
  ["chooseWords", "Pumili ng mga Salita"],
  ["randomWords", "Mga Salitang Pinili nang Sapalaran"],
];

function Dashboard({ user, onLogout, initialNotice }) {
  const [activeTab, setActiveTab] = useState("words");
  const [records, setRecords] = useState({
    words: [],
    quizzes: [],
    announcements: [],
    chapters: [],
    materials: [],
    progress: [],
    logs: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [pendingLock, setPendingLock] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [usage, setUsage] = useState(getUsage());

  const notify = (message, tone = "success") => {
    setToast({ message, tone, key: Date.now() });
  };

  const logActivity = async (entry) => {
    try {
      await createAdminLog(entry);
    } catch (error) {
      notify(
        `Hindi naitala ang admin log: ${error.message || "Hindi alam ang error."}`,
        "error",
      );
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [words, quizzes, announcements, chapters, materials, logs] =
        await Promise.all([
          listDocuments(COLLECTIONS.words),
          listDocuments(COLLECTIONS.quizzes),
          listDocuments(COLLECTIONS.announcements),
          listDocuments(COLLECTIONS.chapters),
          listDocuments(COLLECTIONS.materials),
          listAdminLogs(),
        ]);
      let progress = [];
      try {
        progress = await listProgressRecords();
      } catch (error) {
        notify(
          `Hindi mabuksan ang Pag-unlad. Suriin ang Firestore rules: ${error.message || "Hindi alam ang error."}`,
          "error",
        );
      }
      setRecords({ words, quizzes, announcements, chapters, materials, progress, logs });
      setUsage(getUsage());
    } catch (error) {
      notify(error.message || "Hindi mabuksan ang datos.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const refreshUsage = () => setUsage(getUsage());
    window.addEventListener("usage-updated", refreshUsage);
    window.addEventListener("storage", refreshUsage);
    const timer = window.setInterval(refreshUsage, 60000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("usage-updated", refreshUsage);
      window.removeEventListener("storage", refreshUsage);
    };
  }, []);

  const openCreate = () =>
    setModal({
      mode: "create",
      kind: activeTab,
      values:
        activeTab === "words"
          ? WORD_DEFAULTS
          : activeTab === "quizzes"
            ? QUIZ_DEFAULTS
            : activeTab === "chapters"
              ? CHAPTER_DEFAULTS
              : activeTab === "materials"
                ? MATERIAL_DEFAULTS
              : ANNOUNCEMENT_DEFAULTS,
    });

  const openEdit = (record) =>
    setModal({ mode: "edit", kind: activeTab, values: record });

  const saveRecord = async (values) => {
    setBusy(true);
    try {
      if (modal.kind === "words") {
        if (modal.mode === "create" && Array.isArray(values)) {
          await createWordsBatch(values);
        } else if (modal.mode === "create") {
          await createWord(values);
        }
        else await updateWord(modal.values.firestore_id, values);
      } else if (modal.kind === "quizzes") {
        if (modal.mode === "create") await createQuiz(values);
        else await updateQuiz(modal.values.firestore_id, values);
      } else if (modal.kind === "chapters") {
        if (modal.mode === "create") await createChapter(values);
        else await updateChapter(modal.values.firestore_id, values);
      } else if (modal.kind === "materials") {
        if (modal.mode === "create") await createMaterial(values);
        else await updateMaterial(modal.values.firestore_id, values);
      } else if (modal.mode === "create") {
        await createAnnouncement(values);
      } else {
        await updateAnnouncement(modal.values.firestore_id, values);
      }
      setModal(null);
      notify(
        modal.mode === "create"
          ? "Naitala ang bagong record."
          : "Na-update ang record.",
      );
      await logActivity({
        action: modal.mode === "create" ? "create" : "update",
        entity: modal.kind,
        details:
          modal.kind === "words"
            ? Array.isArray(values)
              ? `${values.length} salita`
              : values.term
            : values.name || values.title || values.number,
      });
      await loadData();
    } catch (error) {
      notify(error.message || "Hindi ma-save ang record.", "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      if (pendingDelete.kind === "words") {
        await deleteWord(pendingDelete.record.firestore_id);
      } else if (pendingDelete.kind === "quizzes") {
        await deleteQuiz(pendingDelete.record.firestore_id);
      } else if (pendingDelete.kind === "materials") {
        await deleteMaterial(pendingDelete.record.firestore_id);
      } else if (pendingDelete.kind === "chapters") {
        await deleteChapter(pendingDelete.record.firestore_id);
      } else if (pendingDelete.kind === "progress") {
        await deleteProgressRecord(pendingDelete.record.firestore_id);
      } else {
        await deleteAnnouncement(pendingDelete.record.firestore_id);
      }
      setPendingDelete(null);
      notify("Na-soft delete ang record.");
      await logActivity({
        action: "delete",
        entity: pendingDelete.kind,
        details:
          pendingDelete.record.term ||
          pendingDelete.record.name ||
          pendingDelete.record.category ||
          pendingDelete.record.title ||
          pendingDelete.record.number ||
          pendingDelete.record.device_id,
      });
      await loadData();
    } catch (error) {
      notify(error.message || "Hindi mabura ang record.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await logActivity({
      action: "logout",
      entity: "auth",
      details: user.email,
    });
    try {
      await signOut(auth);
      onLogout();
    } catch (error) {
      notify(error.message || "Hindi makapag-logout.", "error");
    }
  };

  return (
    <div className="admin-shell">
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Isara ang menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand">
          <img className="brand-logo" src={adarnaLogo} alt="TalaAdarna" />
          <div>
            <strong>TalaAdarna</strong>
            <small>Admin Console</small>
          </div>
        </div>

        <nav aria-label="Admin sections">
          <NavButton
            active={activeTab === "words"}
            icon="Aa"
            label="Mga Salita"
            onClick={() => {
              setActiveTab("words");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "quizzes"}
            icon="?"
            label="Mga Pagsusulit"
            onClick={() => {
              setActiveTab("quizzes");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "announcements"}
            icon="!"
            label="Mga Anunsyo"
            onClick={() => {
              setActiveTab("announcements");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "chapters"}
            icon="K"
            label="Mga Aralin"
            onClick={() => {
              setActiveTab("chapters");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "materials"}
            icon="PDF"
            label="Mga Materyales"
            onClick={() => {
              setActiveTab("materials");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "progress"}
            icon="↗"
            label="Pag-unlad"
            onClick={() => {
              setActiveTab("progress");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "logs"}
            icon="↻"
            label="Admin Logs"
            onClick={() => {
              setActiveTab("logs");
              setMenuOpen(false);
            }}
          />
          <NavButton
            active={activeTab === "limits"}
            icon="%"
            label="Limitasyon"
            onClick={() => {
              setActiveTab("limits");
              setMenuOpen(false);
            }}
          />
        </nav>

        <div className="sync-chip">
          Delta sync ready
        </div>

        <div className="sidebar-account">
          <span title={user.email}>{user.email}</span>
          <button type="button" className="secondary-button" onClick={handleLogout}>
            Mag-logout
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-heading">
            <button
              className="menu-toggle"
              type="button"
              aria-label={menuOpen ? "Isara ang menu" : "Buksan ang menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((isOpen) => !isOpen)}
            >
              <span />
              <span />
              <span />
            </button>
            <div>
              <p className="eyebrow">TalaAdarna Dashboard</p>
              <h1>{tabTitle(activeTab)}</h1>
            </div>
          </div>
          {!["logs", "limits", "progress"].includes(activeTab) && (
            <button
              className={`primary-button ${activeTab === "quizzes" ? "quiz-create-button" : ""}`}
              type="button"
              onClick={openCreate}
            >
            <span aria-hidden="true">＋</span>
            {activeTab === "words"
              ? "Magdagdag ng salita"
              : activeTab === "quizzes"
                ? "Magdagdag ng pagsusulit"
                : activeTab === "materials"
                  ? "Magdagdag ng materyal"
                  : activeTab === "chapters"
                    ? "Magdagdag ng aralin"
                    : "Magdagdag ng anunsyo"}
            </button>
          )}
        </header>

        {loading ? (
          <LoadingState />
        ) : activeTab === "words" ? (
          <WordsScreen
            records={records.words}
            onEdit={openEdit}
            onDelete={(record) =>
              setPendingDelete({ kind: "words", record })
            }
          />
        ) : activeTab === "quizzes" ? (
          <QuizzesScreen
            records={records.quizzes}
            onEdit={openEdit}
            onLock={(record) => setPendingLock(record)}
            onDelete={(record) =>
              setPendingDelete({ kind: "quizzes", record })
            }
          />
        ) : activeTab === "chapters" ? (
          <ChaptersScreen
            records={records.chapters}
            onEdit={openEdit}
            onDelete={(record) =>
              setPendingDelete({ kind: "chapters", record })
            }
          />
        ) : activeTab === "materials" ? (
          <MaterialsScreen
            records={records.materials}
            onEdit={openEdit}
            onDelete={(record) =>
              setPendingDelete({ kind: "materials", record })
            }
          />
        ) : activeTab === "progress" ? (
          <ProgressScreen
            records={records.progress}
            onDelete={(record) =>
              setPendingDelete({ kind: "progress", record })
            }
            onRefresh={loadData}
          />
        ) : activeTab === "logs" ? (
          <AdminLogsScreen records={records.logs} />
        ) : activeTab === "limits" ? (
          <LimitsScreen usage={usage} limits={usageLimits()} />
        ) : (
          <AnnouncementsScreen
            records={records.announcements}
            onEdit={openEdit}
            onDelete={(record) =>
              setPendingDelete({ kind: "announcements", record })
            }
          />
        )}
      </main>

      {modal && (
        <RecordModal
          kind={modal.kind}
          mode={modal.mode}
          values={modal.values}
          wordRecords={records.words}
          chapterRecords={records.chapters}
          busy={busy}
          onClose={() => setModal(null)}
          onSave={saveRecord}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          busy={busy}
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      )}

      {pendingLock && (
        <LockQuizDialog
          quiz={pendingLock}
          busy={busy}
          onCancel={() => setPendingLock(null)}
          onConfirm={async () => {
            setBusy(true);
            try {
              await updateQuiz(pendingLock.firestore_id, {
                ...pendingLock,
                is_locked: !pendingLock.is_locked,
              });
              setPendingLock(null);
              notify(
                pendingLock.is_locked
                  ? "Na-unlock ang pagsusulit."
                  : "Naka-lock na ang pagsusulit.",
              );
              await logActivity({
                action: pendingLock.is_locked ? "unlock" : "lock",
                entity: "quizzes",
                details: pendingLock.name,
              });
              await loadData();
            } catch (error) {
              notify(error.message || "Hindi mabago ang lock ng pagsusulit.", "error");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      {(toast || initialNotice) && (
        <div
          key={toast?.key || "auth-notice"}
          className={`toast ${toast?.tone || "error"}`}
          role="status"
        >
          {toast?.message || initialNotice}
        </div>
      )}
    </div>
  );
}

function tabTitle(tab) {
  return tab === "words"
    ? "Mga Salita / Dictionary"
    : tab === "quizzes"
      ? "Mga Pagsusulit para sa Iyo"
      : tab === "chapters"
        ? "Mga Aralin"
        : tab === "materials"
            ? "Mga Materyales"
            : tab === "progress"
              ? "Pag-unlad"
              : tab === "logs"
                ? "Admin Logs"
                : tab === "limits"
                  ? "Limitasyon"
                  : "Mga Notification Announcement";
}

const EMPTY_PROGRESS_RECORDS = Object.freeze([]);

function ProgressScreen({ records, onDelete, onRefresh }) {
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [activeSection, setActiveSection] = useState("quizzes");
  const [quizView, setQuizView] = useState("mastery");
  const [activityView, setActivityView] = useState("reading");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("recent");

  const devices = useMemo(() => {
    const groups = new Map();
    for (const record of records) {
      const deviceId =
        typeof record.device_id === "string" && record.device_id.trim()
          ? record.device_id
          : "Hindi alam";
      let device = groups.get(deviceId);
      if (!device) {
        device = {
          id: deviceId,
          records: [],
          quizCount: 0,
          studyTimeCount: 0,
          latestActivity: 0,
        };
        groups.set(deviceId, device);
      }
      device.records.push(record);
      if (record.record_type === "quiz_result") device.quizCount++;
      if (record.record_type === "study_time") device.studyTimeCount++;
      device.latestActivity = Math.max(
        device.latestActivity,
        progressRecordTimestamp(record),
      );
    }
    return [...groups.values()];
  }, [records]);

  const selectedDevice =
    devices.find((device) => device.id === selectedDeviceId) || null;
  const selectedRecords = selectedDevice?.records || EMPTY_PROGRESS_RECORDS;
  const quizRecords = useMemo(
    () => selectedRecords.filter((record) => record.record_type === "quiz_result"),
    [selectedRecords],
  );
  const studyTimeRecords = useMemo(
    () => selectedRecords.filter((record) => record.record_type === "study_time"),
    [selectedRecords],
  );
  const isMasteryView =
    activeSection === "quizzes" && quizView === "mastery";
  const isReadingView =
    activeSection === "activities" && activityView === "reading";
  const queryText = query.trim().toLowerCase();

  const visibleDevices = useMemo(() => {
    const matches = devices.filter((device) =>
      device.id.toLowerCase().includes(queryText),
    );
    return matches.sort((a, b) => {
      if (sortBy === "oldest") return a.latestActivity - b.latestActivity;
      if (sortBy === "most_records") return b.records.length - a.records.length;
      if (sortBy === "device_id") return a.id.localeCompare(b.id);
      return b.latestActivity - a.latestActivity;
    });
  }, [devices, queryText, sortBy]);

  const mastery = useMemo(() => {
    const byLesson = new Map();
    for (const record of quizRecords) {
      const details = parseQuizProgressDetails(record.details);
      const lesson = Number(details.kabanata);
      if (!Number.isInteger(lesson) || lesson < 2 || lesson > 45) continue;
      const result = byLesson.get(lesson) || { score: 0, maxScore: 0 };
      result.score += Number(record.score) || 0;
      result.maxScore += Number(record.max_score) || 0;
      byLesson.set(lesson, result);
    }
    return [...byLesson.entries()].map(([lesson, result]) => ({
      lesson,
      ...result,
      percent: result.maxScore
        ? Math.round((result.score / result.maxScore) * 100)
        : 0,
    }));
  }, [quizRecords]);

  const masteryMatches = mastery
    .filter((item) =>
      `aralin ${item.lesson} ${item.percent}% ${item.score} ${item.maxScore}`
        .toLowerCase()
        .includes(queryText),
    )
    .sort((a, b) => {
      if (sortBy === "lesson_desc") return b.lesson - a.lesson;
      if (sortBy === "mastery_high") return b.percent - a.percent;
      if (sortBy === "mastery_low") return a.percent - b.percent;
      return a.lesson - b.lesson;
    });

  const currentRecords = isMasteryView
    ? []
    : isReadingView
      ? studyTimeRecords.filter((record) => record.category === "reading")
      : activeSection === "quizzes"
        ? quizRecords
        : studyTimeRecords;
  const visibleRecords = currentRecords
    .filter((record) => progressRecordMatches(record, queryText))
    .sort((a, b) => compareProgressRecords(a, b, sortBy));

  const readingSeconds = studyTimeRecords
    .filter((record) => record.category === "reading")
    .reduce(
      (total, record) => total + (Number(record.duration_seconds) || 0),
      0,
    );
  const activityTotals = ["reading", "search"].map((category) => ({
    category,
    seconds: studyTimeRecords
      .filter((record) => record.category === category)
      .reduce(
        (total, record) => total + (Number(record.duration_seconds) || 0),
        0,
      ),
  }));
  const sortOptions = !selectedDevice
    ? [
        ["recent", "Pinakabagong aktibidad"],
        ["oldest", "Pinakalumang aktibidad"],
        ["most_records", "Pinakamaraming tala"],
        ["device_id", "Device ID A–Z"],
      ]
    : isMasteryView
      ? [
          ["lesson_asc", "Aralin pataas"],
          ["lesson_desc", "Aralin pababa"],
          ["mastery_high", "Pinakamataas na mastery"],
          ["mastery_low", "Pinakamababang mastery"],
        ]
      : [
          ["newest", "Pinakabago"],
          ["oldest", "Pinakaluma"],
          ["longest", "Pinakamahabang oras"],
          ["lesson", "Aralin"],
        ];
  const searchPlaceholder = !selectedDevice
    ? "Maghanap ng device ID..."
    : isMasteryView
      ? "Maghanap ng Aralin..."
      : activeSection === "quizzes"
        ? "Maghanap ng pagsusulit, sagot, o Aralin..."
        : "Maghanap ng gawain, Aralin, o petsa...";

  const openDevice = (deviceId) => {
    setSelectedDeviceId(deviceId);
    setActiveSection("quizzes");
    setQuizView("mastery");
    setActivityView("reading");
    setQuery("");
    setSortBy("lesson_asc");
  };

  const switchSection = (section) => {
    setActiveSection(section);
    setQuery("");
    setSortBy(section === "quizzes" ? "lesson_asc" : "newest");
  };

  const switchQuizView = (view) => {
    setQuizView(view);
    setQuery("");
    setSortBy(view === "mastery" ? "lesson_asc" : "newest");
  };

  const switchActivityView = (view) => {
    setActivityView(view);
    setQuery("");
    setSortBy("newest");
  };

  return (
    <section className="content">
      <p className="section-note">
        Anonymous na tala ng pag-unlad mula sa app. Hiwalay ang device ID ng
        bawat installation; walang pangalan ng gumagamit na ipinapadala.
      </p>
      {!selectedDevice && selectedDeviceId ? (
        <div className="progress-empty">
          <span aria-hidden="true">↗</span>
          <p>Wala nang tala para sa device na ito.</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setSelectedDeviceId(null)}
          >
            Bumalik sa mga device
          </button>
        </div>
      ) : !selectedDevice ? (
        <>
          <div className="progress-summary">
            <article className="usage-card">
              <h2>Mga device</h2>
              <strong className="tabular-nums">{devices.length}</strong>
            </article>
            <article className="usage-card">
              <h2>Mga pagsusulit</h2>
              <strong className="tabular-nums">
                {records.filter((record) => record.record_type === "quiz_result").length}
              </strong>
            </article>
            <article className="usage-card">
              <h2>Mga tala ng oras</h2>
              <strong className="tabular-nums">
                {records.filter((record) => record.record_type === "study_time").length}
              </strong>
            </article>
          </div>
          <Toolbar
            query={query}
            onQuery={setQuery}
            placeholder="Maghanap ng device ID..."
          >
            <select
              aria-label="Ayusin ang mga device"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              {sortOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button className="secondary-button" type="button" onClick={onRefresh}>
              I-refresh
            </button>
          </Toolbar>
          <div className="progress-devices">
            {visibleDevices.map((device) => (
              <button
                type="button"
                className="progress-device-row"
                key={device.id}
                onClick={() => openDevice(device.id)}
              >
                <span className="progress-device-identity">
                  <strong>Device ID</strong>
                  <code>{device.id}</code>
                </span>
                <span className="progress-device-stat">
                  <strong>{device.quizCount}</strong>
                  <span>Pagsusulit</span>
                </span>
                <span className="progress-device-stat">
                  <strong>{device.studyTimeCount}</strong>
                  <span>Tala ng oras</span>
                </span>
                <span className="progress-device-latest">
                  Huling aktibidad
                  <strong>{formatProgressDateTime(device.latestActivity)}</strong>
                </span>
                <span className="progress-device-open" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
            {visibleDevices.length === 0 && (
              <div className="progress-empty">
                <span aria-hidden="true">↗</span>
                <p>
                  {records.length
                    ? "Walang device na tumutugma sa paghahanap."
                    : "Wala pang na-sync na Pag-unlad. Buksan o i-refresh ang Pag-unlad tab sa app habang online."}
                </p>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <header className="progress-device-header">
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setSelectedDeviceId(null);
                setQuery("");
                setSortBy("recent");
              }}
            >
              ← Mga device
            </button>
            <div className="progress-device-heading">
              <p className="eyebrow">Pag-unlad ng device</p>
              <h2>
                <code>{selectedDevice.id}</code>
              </h2>
              <p>
                {selectedDevice.quizCount} pagsusulit ·{" "}
                {selectedDevice.studyTimeCount} tala ng oras
              </p>
            </div>
          </header>
          <div className="progress-tabs" role="tablist" aria-label="Uri ng pag-unlad">
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "quizzes"}
              className={activeSection === "quizzes" ? "active" : ""}
              onClick={() => switchSection("quizzes")}
            >
              Mga Pagsusulit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "activities"}
              className={activeSection === "activities" ? "active" : ""}
              onClick={() => switchSection("activities")}
            >
              Pagbasa at mga Gawain
            </button>
          </div>
          {activeSection === "quizzes" ? (
            <div className="progress-pills" role="tablist" aria-label="Mga detalye ng pagsusulit">
              <button
                type="button"
                role="tab"
                aria-selected={quizView === "mastery"}
                className={quizView === "mastery" ? "active" : ""}
                onClick={() => switchQuizView("mastery")}
              >
                Pagkadalubhasa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={quizView === "results"}
                className={quizView === "results" ? "active" : ""}
                onClick={() => switchQuizView("results")}
              >
                Mga Resulta at Oras ng Pagsusulit
              </button>
            </div>
          ) : (
            <div className="progress-pills" role="tablist" aria-label="Mga detalye ng pagbasa at gawain">
              <button
                type="button"
                role="tab"
                aria-selected={activityView === "reading"}
                className={activityView === "reading" ? "active" : ""}
                onClick={() => switchActivityView("reading")}
              >
                Oras ng Pagbasa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activityView === "breakdown"}
                className={activityView === "breakdown" ? "active" : ""}
                onClick={() => switchActivityView("breakdown")}
              >
                Paghahati ng Oras
              </button>
            </div>
          )}
        <Toolbar
          query={query}
          onQuery={setQuery}
          placeholder={searchPlaceholder}
        >
          <select
            aria-label="Ayusin ang mga tala"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
          >
            {sortOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button className="secondary-button" type="button" onClick={onRefresh}>
            I-refresh
          </button>
        </Toolbar>
          {isMasteryView ? (
            <div className="progress-mastery">
              <h2>Pagkadalubhasa sa Aralin</h2>
              {masteryMatches.length === 0 ? (
                <div className="progress-empty">
                  <span aria-hidden="true">↗</span>
                  <p>
                    {mastery.length
                      ? "Walang Aralin na tumutugma sa paghahanap."
                      : "Wala pang resulta ng pagsusulit na naka-link sa isang Aralin."}
                  </p>
                </div>
              ) : (
                masteryMatches.map((item) => (
                  <div className="progress-mastery-row" key={item.lesson}>
                    <strong>Aralin {item.lesson}</strong>
                    <span>{item.percent}%</span>
                    <span>
                      {item.score}/{item.maxScore}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {isReadingView && (
                <div className="progress-summary progress-summary-single">
                  <article className="usage-card">
                    <h2>Kabuuang oras ng pagbasa</h2>
                    <strong>{formatProgressDuration(readingSeconds)}</strong>
                  </article>
                </div>
              )}
              {activeSection === "activities" && activityView === "breakdown" && (
                <div className="progress-summary progress-time-breakdown">
                  {activityTotals.map(({ category, seconds }) => (
                    <article className="usage-card" key={category}>
                      <h2>
                        {category === "reading"
                          ? "Pagbasa"
                          : "Paghahanap ng salita"}
                      </h2>
                      <strong>{formatProgressDuration(seconds)}</strong>
                    </article>
                  ))}
                </div>
              )}
              <div className="progress-list">
                {visibleRecords.map((record) => (
                  <ProgressRecordCard
                    key={record.firestore_id}
                    record={record}
                    onDelete={onDelete}
                  />
                ))}
                {visibleRecords.length === 0 && (
                  <div className="progress-empty">
                    <span aria-hidden="true">↗</span>
                    <p>
                      {currentRecords.length
                        ? "Walang tala na tumutugma sa paghahanap."
                        : activeSection === "quizzes"
                          ? "Wala pang resulta ng pagsusulit para sa device na ito."
                          : isReadingView
                            ? "Wala pang tala ng pagbasa para sa device na ito."
                            : "Wala pang tala ng oras para sa device na ito."}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function ProgressRecordCard({ record, onDelete }) {
  const isQuiz = record.record_type === "quiz_result";
  const details = isQuiz ? parseQuizProgressDetails(record.details) : {};
  const questions = Array.isArray(details.questions) ? details.questions : [];
  const timestamp = isQuiz ? record.completed_at : record.started_at;
  const duration = isQuiz ? details.durationSeconds : record.duration_seconds;
  const lesson = isQuiz ? details.kabanata : record.aralin_number;
  const label = isQuiz
    ? record.name || "Pagsusulit"
    : record.category === "reading"
      ? "Pagbasa"
      : record.category === "search"
        ? "Paghahanap ng salita"
        : "Tala ng oras";

  return (
    <article className="progress-card">
      <div className="progress-card-heading">
        <div>
          <span className="mini-badge">
            {isQuiz ? "Pagsusulit" : "Oras ng pag-aaral"}
          </span>
          <h3>{label}</h3>
        </div>
        <button
          type="button"
          className="danger chapter-delete"
          onClick={() => onDelete(record)}
          aria-label={`Burahin ang ${label}`}
        >
          Burahin
        </button>
      </div>
      <div className="progress-card-meta">
        {lesson != null && <span>Aralin {lesson}</span>}
        {isQuiz && (
          <>
            <span>
              {details.groupType === "group"
                ? "Pangkatang Gawain"
                : "Isahang Gawain"}
            </span>
            <span>
              {Number(record.score) || 0}/{Number(record.max_score) || 0}
            </span>
          </>
        )}
        <span>{formatProgressDuration(duration)}</span>
        <span>{formatProgressDateTime(timestamp)}</span>
      </div>
      {questions.length > 0 && (
        <details className="progress-answers">
          <summary>Tingnan ang mga sagot ({questions.length})</summary>
          <ol>
            {questions.map((answer, index) => (
              <li key={`${record.firestore_id}-${index}`}>
                <strong>{answer.prompt || `Tanong ${index + 1}`}</strong>
                <p>
                  Sagot ng gumagamit: {answer.selectedAnswer || "Walang sagot"}
                </p>
                <p>Tamang sagot: {answer.answer || "—"}</p>
                <span>
                  {answer.correct === true
                    ? "Tama"
                    : answer.correct === false
                      ? "Mali"
                      : "Hindi naitala"}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

function AdminLogsScreen({ records }) {
  return (
    <section className="content">
      <p className="section-note">
        Huling 100 admin activity records mula sa Firestore.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Petsa</th>
              <th>Admin</th>
              <th>Gawain</th>
              <th>Bahagi</th>
              <th>Detalye</th>
            </tr>
          </thead>
          <tbody>
            {records.length ? (
              records.map((record) => (
                <tr key={record.firestore_id}>
                  <td data-label="Petsa">{formatTimestamp(record.created_at)}</td>
                  <td data-label="Admin">{record.actor_email || "Hindi alam"}</td>
                  <td data-label="Gawain">{record.action || "—"}</td>
                  <td data-label="Bahagi">{record.entity || "—"}</td>
                  <td data-label="Detalye">{record.details || "—"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-cell" colSpan="5">
                  Wala pang admin activity logs.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LimitsScreen({ usage, limits }) {
  const metrics = [
    {
      label: "Firestore reads (daily)",
      amount: usage.reads,
      limitValue: limits.reads,
      description: "Mga document read na naitala ng admin app ngayong araw.",
    },
    {
      label: "Firestore writes (daily)",
      amount: usage.writes,
      limitValue: limits.writes,
      description:
        "Mga document write; kasama ang sync-state write at soft deletes.",
    },
    {
      label: "Firestore deletes (daily)",
      amount: usage.deletes,
      limitValue: limits.deletes,
      description:
        "Hard deletes. Soft deletes ng admin app ay binibilang bilang writes.",
    },
    {
      label: "Cloudinary uploads (monthly target)",
      amount: usage.cloudinary,
      limitValue: limits.cloudinary,
      description:
        "Matagumpay na image/audio uploads ngayong UTC calendar month.",
    },
  ];

  return (
    <section className="content">
      <p className="section-note">
        Firebase usage day: {usage.firestoreDay} (Pacific Time) · Cloudinary
        calendar month: {usage.cloudinaryMonth} UTC. Mga bilang ito ng admin
        activity sa browser na ito, hindi live project-wide billing o Cloudinary
        credits.
      </p>
      <div className="usage-grid">
        {metrics.map(({ label, amount, limitValue, description }) => (
          <UsageMeter
            key={label}
            label={label}
            amount={amount}
            limitValue={limitValue}
            description={description}
          />
        ))}
      </div>
    </section>
  );
}

function UsageMeter({ label, amount, limitValue, description }) {
  const percentage = Math.min(100, Math.round((amount / limitValue) * 100));
  return (
    <article className="usage-card">
      <div className="usage-card-heading">
        <h2>{label}</h2>
        <strong>{percentage}%</strong>
      </div>
      <p>{description}</p>
      <div
        className="usage-track"
        role="progressbar"
        aria-label={`${label} na pagtatantiya`}
        aria-valuemin="0"
        aria-valuemax={limitValue}
        aria-valuenow={amount}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
      <small>
        {amount.toLocaleString()} / {limitValue.toLocaleString()}
      </small>
    </article>
  );
}

function NavButton({ active, icon, label, onClick }) {
  return (
    <button
      type="button"
      className={active ? "nav-button active" : "nav-button"}
      onClick={onClick}
    >
      <span className="nav-icon">{icon}</span>
      {label}
    </button>
  );
}

function LoadingState() {
  return (
    <div className="loading-card">
      <span className="spinner" />
      <p>Kinukuha ang datos...</p>
    </div>
  );
}

function WordsScreen({ records, onEdit, onDelete }) {
  const [query, setQuery] = useState("");
  const [chapter, setChapter] = useState("all");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery =
        !needle ||
        [record.term, record.definition, record.part_of_speech]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      const matchesChapter =
        chapter === "all" ||
        String(record.kabanata ?? "") === chapter;
      return matchesQuery && matchesChapter;
    });
  }, [records, query, chapter]);

  const chapters = [...new Set(records.map((item) => item.kabanata))]
    .filter((value) => value !== null && value !== undefined && value !== "")
    .sort((a, b) => Number(a) - Number(b));

  return (
    <section className="content">
      <Toolbar
        query={query}
        onQuery={setQuery}
        placeholder="Maghanap ng salita o kahulugan..."
      >
        <select value={chapter} onChange={(event) => setChapter(event.target.value)}>
          <option value="all">Lahat ng aralin</option>
          {chapters.map((value) => (
            <option key={value} value={String(value)}>
              Aralin {value}
            </option>
          ))}
        </select>
      </Toolbar>
      <DataTable
        empty="Walang salitang tumutugma."
        columns={[
          "Salita",
          "Kahulugan",
          "Aralin",
          "Bahagi",
          "Audio",
          "Larawan",
          "",
        ]}
      >
        {filtered.map((record) => (
          <tr key={record.firestore_id}>
            <td>
              <strong>{record.term}</strong>
              {record.is_saved === 1 && <span className="mini-badge">Saved</span>}
            </td>
            <td className="truncate">{record.definition}</td>
            <td>{record.kabanata ?? "—"}</td>
            <td>{record.part_of_speech || "—"}</td>
            <td>
              {record.audio_url ? (
                <span
                  className="audio-indicator"
                  role="img"
                  aria-label="May pronunciation audio"
                  title="May pronunciation audio"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 9v6h4l5 4V5L8 9H4z" />
                    <path d="M16 9a5 5 0 010 6m2-9a9 9 0 010 12" />
                  </svg>
                </span>
              ) : (
                "—"
              )}
            </td>
            <td>
              {record.image_url ? (
                <img
                  className="table-image"
                  src={record.image_url}
                  alt={record.term}
                />
              ) : (
                "—"
              )}
            </td>
            <td>
              <RowActions
                onEdit={() => onEdit(record)}
                onDelete={() => onDelete(record)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function QuizzesScreen({ records, onEdit, onLock, onDelete }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("all");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery =
        !needle ||
        [record.name, record.mode, record.source]
          .join(" ")
          .toLowerCase()
          .includes(needle);
      return matchesQuery && (mode === "all" || record.mode === mode);
    });
  }, [records, query, mode]);

  return (
    <section className="content">
      <Toolbar
        query={query}
        onQuery={setQuery}
        placeholder="Maghanap ng pangalan o uri..."
      >
        <select value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="all">Lahat ng uri</option>
          {QUIZ_MODES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Toolbar>
      <DataTable
        empty="Walang pagsusulit na tumutugma."
        columns={["Pangalan", "Uri", "Source", "Aralin", "Bahagi", "Mga Tanong", "Status", ""]}
      >
        {filtered.map((record) => (
          <tr key={record.firestore_id}>
            <td>
              <strong>{record.name}</strong>
              <span className="mini-badge admin">
                {record.group_type === "individual"
                  ? "Indibidwal"
                  : "Pangkatang Gawain"}
              </span>
            </td>
            <td>{quizModeLabel(record.mode)}</td>
            <td>{quizSourceLabel(record.source)}</td>
            <td>
              {record.group_type === "individual"
                ? record.kabanata_number
                  ? `Aralin ${record.kabanata_number}`
                  : "—"
                : "—"}
            </td>
            <td>
              {record.group_type !== "individual" && record.part_number
                ? `${partLabel(record.part_number)} Bahagi`
                : "—"}
            </td>
            <td className="tabular-nums">{questionCount(record.questions)}</td>
            <td>
              <span className={`quiz-status-badge ${record.is_locked ? "locked" : "unlocked"}`}>
                <span aria-hidden="true" />
                {record.is_locked ? "Naka-lock" : "Hindi naka-lock"}
              </span>
            </td>
            <td>
              <RowActions
                onEdit={() => onEdit(record)}
                lockLabel={record.is_locked ? "I-unlock" : "I-lock"}
                onLock={() => onLock(record)}
                onDelete={() => onDelete(record)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function AnnouncementsScreen({ records, onEdit, onDelete }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter(
      (record) =>
        !needle ||
        [record.title, record.body, record.type]
          .join(" ")
          .toLowerCase()
          .includes(needle),
    );
  }, [records, query]);

  return (
    <section className="content">
      <Toolbar
        query={query}
        onQuery={setQuery}
        placeholder="Maghanap ng anunsyo..."
      />
      <DataTable
        empty="Walang anunsyo na tumutugma."
        columns={["Pamagat", "Nilalaman", "Uri", "Nilikha", ""]}
      >
        {filtered.map((record) => (
          <tr key={record.firestore_id}>
            <td>
              <strong>{record.title}</strong>
            </td>
            <td className="truncate">{record.body}</td>
            <td>
              <span className={`type-badge ${record.type}`}>{record.type}</span>
            </td>
            <td>{formatTimestamp(record.created_at)}</td>
            <td>
              <RowActions
                onEdit={() => onEdit(record)}
                onDelete={() => onDelete(record)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function MaterialsScreen({ records, onEdit, onDelete }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return records.filter(
      (record) =>
        !needle ||
        [record.title, record.description, record.file_name]
          .join(" ")
          .toLowerCase()
          .includes(needle),
    );
  }, [records, query]);

  return (
    <section className="content">
      <Toolbar query={query} onQuery={setQuery} placeholder="Maghanap ng materyal..." />
      <DataTable
        empty="Wala pang PDF na materyal."
        columns={["Pamagat", "Paglalarawan", "PDF", "Huling update", ""]}
      >
        {filtered.map((record) => (
          <tr key={record.firestore_id}>
            <td><strong>{record.title}</strong></td>
            <td className="truncate">{record.description}</td>
            <td>
              <a href={record.file_url} target="_blank" rel="noreferrer">
                {record.file_name || "Buksan ang PDF"}
              </a>
            </td>
            <td>{formatTimestamp(record.updated_at)}</td>
            <td>
              <RowActions
                onEdit={() => onEdit(record)}
                onDelete={() => onDelete(record)}
              />
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function ChaptersScreen({ records, onEdit, onDelete }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return [...records]
      .filter(
        (record) =>
          Number(record.number) >= 2 && Number(record.number) <= 45,
      )
      .sort((a, b) => Number(a.number) - Number(b.number))
      .filter(
        (record) =>
          !needle ||
          `${record.number} ${record.title} ${record.description}`
            .toLowerCase()
            .includes(needle),
      );
  }, [records, query]);

  return (
    <section className="content">
      <Toolbar
        query={query}
        onQuery={setQuery}
        placeholder="Maghanap ng aralin..."
      />
      <div className="chapter-grid">
        {filtered.map((chapter) => (
          <article className="chapter-card" key={chapter.firestore_id}>
            <div className="chapter-image">
              {chapter.image_url ? (
                <img src={chapter.image_url} alt={chapter.title} />
              ) : (
                <span>Walang larawan</span>
              )}
            </div>
            <div className="chapter-card-body">
              <p className="chapter-number">Aralin {chapter.number}</p>
              <h2>{chapter.title}</h2>
              <p className="chapter-description">{chapter.description}</p>
              <div className="row-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => onEdit(chapter)}
                >
                  I-edit ang aralin
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => onDelete(chapter)}
                >
                  Burahin
                </button>
              </div>
            </div>
          </article>
        ))}
        {filtered.length === 0 && (
          <div className="empty-card">Walang araling tumutugma.</div>
        )}
      </div>
    </section>
  );
}

function Toolbar({ query, onQuery, placeholder, children }) {
  return (
    <div className="toolbar">
      <label className="search-box">
        <span aria-hidden="true">⌕</span>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={placeholder}
        />
      </label>
      {children}
    </div>
  );
}

function DataTable({ columns, children, empty }) {
  const rows = Array.isArray(children) ? children : [children];
  const labeledRows = rows.map((row) => {
    if (!isValidElement(row) || row.type !== "tr") return row;
    return cloneElement(
      row,
      undefined,
      Children.toArray(row.props.children).map((cell, index) =>
        isValidElement(cell) && cell.type === "td"
          ? cloneElement(cell, { "data-label": columns[index] || "" })
          : cell,
      ),
    );
  });
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="empty-cell">
                {empty}
              </td>
            </tr>
          ) : (
            labeledRows
          )}
        </tbody>
      </table>
    </div>
  );
}

function RowActions({ onEdit, onDelete, lockLabel, onLock }) {
  return (
    <div className="row-actions">
      <button type="button" onClick={onEdit}>
        I-edit
      </button>
      {onLock && (
        <button type="button" className="secondary-button" onClick={onLock}>
          {lockLabel}
        </button>
      )}
      <button type="button" className="danger" onClick={onDelete}>
        Burahin
      </button>
    </div>
  );
}

function RecordModal({
  kind,
  mode,
  values,
  wordRecords,
  chapterRecords,
  busy,
  onClose,
  onSave,
}) {
  const [form, setForm] = useState(() => {
    const defaults =
      kind === "words"
        ? WORD_DEFAULTS
        : kind === "quizzes"
          ? QUIZ_DEFAULTS
          : kind === "chapters"
            ? CHAPTER_DEFAULTS
            : kind === "materials"
              ? MATERIAL_DEFAULTS
              : ANNOUNCEMENT_DEFAULTS;
    const initialForm = { ...defaults, ...values };
    if (kind === "words") {
      for (const field of [
        "term",
        "definition",
        "part_of_speech",
        "synonyms",
        "antonyms",
        "sample_sentence",
        "image_path",
        "image_url",
        "audio_url",
      ]) {
        if (typeof initialForm[field] !== "string") initialForm[field] = "";
      }
      if (initialForm.kabanata == null) initialForm.kabanata = "";
    }
    return initialForm;
  });
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);

  const setValue = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (kind === "chapters" && name === "number" && mode === "create") {
      const number = Number(value);
      if (
        Number.isInteger(number) &&
        chapterRecords.some(
          (chapter) => Number(chapter.number) === number,
        )
      ) {
        setError("Mayroon nang Aralin sa numerong ito.");
      } else if (Number.isInteger(number) && number >= 2 && number <= 45) {
        setError("");
      }
    }
  };

  const validate = () => {
    if (kind === "words") {
      if (!form.term.trim() || !form.definition.trim()) {
        return "Kailangan ang term at definition.";
      }
      if (
        form.kabanata !== "" &&
        (!Number.isInteger(Number(form.kabanata)) ||
          Number(form.kabanata) < 2 ||
          Number(form.kabanata) > 45)
      ) {
        return "Aralin ay dapat mula 2 hanggang 45.";
      }
    }
    if (kind === "quizzes") {
      if (!form.name.trim()) return "Kailangan ang pangalan ng pagsusulit.";
      try {
        const parsed = JSON.parse(form.questions);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          return "Dapat may kahit isang tanong sa questions JSON.";
        }
        if (
          parsed.some(
            (item) =>
              !item ||
              typeof item.prompt !== "string" ||
              typeof item.answer !== "string",
          )
        ) {
          return "Bawat tanong ay dapat may prompt at answer.";
        }
      } catch {
        return "Hindi wastong JSON ang questions.";
      }
      if (
        form.kabanata_number !== "" &&
        (!Number.isInteger(Number(form.kabanata_number)) ||
          Number(form.kabanata_number) < 2 ||
          Number(form.kabanata_number) > 45)
      ) {
        return "Aralin number ay dapat mula 2 hanggang 45.";
      }
      if (![1, 2, 3].includes(Number(form.part_number))) {
        return "Pumili ng wastong bahagi para sa pangkatang gawain.";
      }
    }
    if (kind === "announcements") {
      if (!form.title.trim() || !form.body.trim()) {
        return "Kailangan ang title at body.";
      }
    }
    if (kind === "chapters") {
      if (!form.title.trim() || !form.description.trim()) {
        return "Kailangan ang title at description.";
      }
      if (
        !Number.isInteger(Number(form.number)) ||
        Number(form.number) < 2 ||
        Number(form.number) > 45
      ) {
        return "Aralin ay dapat mula 2 hanggang 45.";
      }
      const duplicate = chapterRecords.some(
        (chapter) =>
          Number(chapter.number) === Number(form.number) &&
          chapter.firestore_id !== values.firestore_id,
      );
      if (duplicate) return "Mayroon nang Aralin sa numerong ito.";
    }
    if (kind === "materials") {
      if (!form.title.trim() || !form.file_url.trim() || !form.file_name.trim()) {
        return "Kailangan ang pamagat at PDF file.";
      }
    }
    return "";
  };

  const submit = (event) => {
    event.preventDefault();
    if (kind === "words" && audioUploading) {
      setError("Hintaying matapos ang pag-upload ng audio.");
      return;
    }
    if (kind === "materials" && uploading) {
      setError("Hintaying matapos ang pag-upload ng PDF.");
      return;
    }
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    onSave(form);
  };

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const secureUrl = await uploadImage(file);
      setValue("image_url", secureUrl);
    } catch (uploadError) {
      setError(uploadError.message || "Hindi ma-upload ang larawan.");
    } finally {
      setUploading(false);
    }
  };

  const handleAudioUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAudioUploading(true);
    setError("");
    try {
      setValue("audio_url", await uploadAudio(file));
    } catch (uploadError) {
      setError(uploadError.message || "Hindi ma-upload ang audio.");
    } finally {
      setAudioUploading(false);
    }
  };

  const handlePdfUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      setValue("file_url", await uploadPdf(file));
      setValue("file_name", file.name);
    } catch (uploadError) {
      setError(uploadError.message || "Hindi ma-upload ang PDF.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  if (kind === "quizzes" && mode === "create") {
    return (
      <QuizCreateWizard
        wordRecords={wordRecords}
        chapterRecords={chapterRecords}
        busy={busy}
        onClose={onClose}
        onSave={onSave}
      />
    );
  }

  if (kind === "quizzes" && mode === "edit") {
    return (
      <QuizEditWizard
        values={values}
        busy={busy}
        onClose={onClose}
        onSave={onSave}
      />
    );
  }

  if (kind === "words" && mode === "create") {
    return (
      <WordBatchWizard
        chapterRecords={chapterRecords}
        busy={busy}
        onClose={onClose}
        onSave={onSave}
      />
    );
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">
              {mode === "create" ? "Bagong record" : "I-edit ang record"}
            </p>
            <h2>{modalTitle(kind)}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          {kind === "words" ? (
            <WordForm
              form={form}
              setValue={setValue}
              uploading={uploading}
              onUpload={handleUpload}
              audioUploading={audioUploading}
              onAudioUpload={handleAudioUpload}
            />
          ) : kind === "chapters" ? (
            <ChapterForm
              form={form}
              setValue={setValue}
              uploading={uploading}
              onUpload={handleUpload}
            />
          ) : kind === "materials" ? (
            <MaterialForm
              form={form}
              setValue={setValue}
              uploading={uploading}
              onUpload={handlePdfUpload}
            />
          ) : (
            <AnnouncementForm form={form} setValue={setValue} />
          )}

          {error && <p className="form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Kanselahin
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={
                busy ||
                audioUploading ||
                (kind === "materials" && uploading)
              }
            >
              {busy
                ? "Itinatala..."
                : audioUploading
                  ? "Ina-upload ang audio..."
                  : uploading && kind === "materials"
                    ? "Ina-upload ang PDF..."
                  : "I-save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WordForm({
  form,
  setValue,
  uploading,
  onUpload,
  audioUploading,
  onAudioUpload,
}) {
  return (
    <div className="form-grid">
      <Field label="term *">
        <input
          value={form.term}
          onChange={(event) => setValue("term", event.target.value)}
        />
      </Field>
      <Field label="definition *">
        <textarea
          value={form.definition}
          onChange={(event) => setValue("definition", event.target.value)}
        />
      </Field>
      <Field label="Aralin">
        <input
          type="number"
          min="2"
          max="45"
          value={form.kabanata}
          onChange={(event) => setValue("kabanata", event.target.value)}
        />
      </Field>
      <Field label="part_of_speech">
        <select
          value={form.part_of_speech}
          onChange={(event) =>
            setValue("part_of_speech", event.target.value)
          }
        >
          <option value="">Pumili</option>
          {PART_OF_SPEECH_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </Field>
      <Field label="synonyms">
        <input
          value={form.synonyms}
          onChange={(event) => setValue("synonyms", event.target.value)}
        />
      </Field>
      <Field label="antonyms">
        <input
          value={form.antonyms}
          onChange={(event) => setValue("antonyms", event.target.value)}
        />
      </Field>
      <Field label="sample_sentence" wide>
        <textarea
          value={form.sample_sentence}
          onChange={(event) =>
            setValue("sample_sentence", event.target.value)
          }
        />
      </Field>
      <Field label="audio_url" wide>
        <div className="upload-row">
          <label className="upload-button">
            {audioUploading ? "Ina-upload..." : "Upload MP3"}
            <input
              type="file"
              accept="audio/mpeg,audio/mp3,.mp3"
              onChange={onAudioUpload}
              disabled={audioUploading}
            />
          </label>
          {form.audio_url && (
            <button
              type="button"
              className="secondary-button"
              disabled={audioUploading}
              onClick={() => setValue("audio_url", "")}
            >
              Remove Audio
            </button>
          )}
        </div>
        {form.audio_url && (
          <audio
            className="audio-preview"
            controls
            preload="none"
            src={form.audio_url}
          />
        )}
      </Field>
      <Field label="image_url" wide>
        <div className="upload-row">
          <input
            value={form.image_url}
            onChange={(event) => setValue("image_url", event.target.value)}
            placeholder="Cloudinary secure_url"
          />
          <label className="upload-button">
            {uploading ? "Ina-upload..." : "Upload"}
            <input type="file" accept="image/*" onChange={onUpload} />
          </label>
        </div>
        {form.image_url && (
          <div className="image-preview">
            <img src={form.image_url} alt="Preview" />
          </div>
        )}
      </Field>
    </div>
  );
}

function WordBatchWizard({
  chapterRecords,
  busy,
  onClose,
  onSave,
}) {
  const [step, setStep] = useState(0);
  const [chapter, setChapter] = useState("");
  const [cards, setCards] = useState([]);
  const [draft, setDraft] = useState(WORD_DEFAULTS);
  const [editingIndex, setEditingIndex] = useState(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);

  const chapterOptions = useMemo(() => {
    const numbers = chapterRecords
      .map((record) => Number(record.number))
      .filter(
        (number) =>
          Number.isInteger(number) && number >= 2 && number <= 45,
      )
      .sort((a, b) => a - b);
    return numbers.length > 0
      ? numbers
      : Array.from({ length: 44 }, (_, index) => index + 2);
  }, [chapterRecords]);

  const openDraft = (index = null) => {
    setError("");
    setEditingIndex(index);
    setDraft(
      index === null
        ? {
            ...WORD_DEFAULTS,
            kabanata: chapter,
          }
        : { ...cards[index] },
    );
    setStep(2);
  };

  const setDraftValue = (name, value) =>
    setDraft((current) => ({ ...current, [name]: value }));

  const confirmDraft = () => {
    if (!draft.term.trim() || !draft.definition.trim()) {
      setError("Kailangan ang term at definition.");
      return;
    }
    if (
      draft.kabanata === "" ||
      !Number.isInteger(Number(draft.kabanata)) ||
      Number(draft.kabanata) < 2 ||
      Number(draft.kabanata) > 45
    ) {
      setError("Pumili ng aralin.");
      return;
    }
    const normalized = {
      ...draft,
      term: draft.term.trim(),
      definition: draft.definition.trim(),
      kabanata: Number(draft.kabanata),
      part_of_speech: draft.part_of_speech.trim(),
      synonyms: draft.synonyms.trim(),
      antonyms: draft.antonyms.trim(),
      sample_sentence: draft.sample_sentence.trim(),
      image_path: draft.image_path.trim(),
      image_url: draft.image_url.trim(),
      audio_url: draft.audio_url.trim(),
    };
    setCards((current) =>
      editingIndex === null
        ? [...current, normalized]
        : current.map((card, index) =>
            index === editingIndex ? normalized : card,
          ),
    );
    setError("");
    setEditingIndex(null);
    setStep(1);
  };

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      setDraftValue("image_url", await uploadImage(file));
    } catch (uploadError) {
      setError(uploadError.message || "Hindi ma-upload ang larawan.");
    } finally {
      setUploading(false);
    }
  };

  const handleAudioUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setAudioUploading(true);
    setError("");
    try {
      setDraftValue("audio_url", await uploadAudio(file));
    } catch (uploadError) {
      setError(uploadError.message || "Hindi ma-upload ang audio.");
    } finally {
      setAudioUploading(false);
    }
  };

  const saveBatch = () => {
    if (cards.length === 0) {
      setError("Magdagdag ng kahit isang salita muna.");
      return;
    }
    onSave(cards);
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal word-wizard" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">Bagong Dictionary Entry</p>
            <h2>
              {step === 0
                ? "Piliin ang aralin"
                : step === 1
                  ? "Mga salitang idadagdag"
                  : editingIndex === null
                    ? "Magdagdag ng salita"
                    : "I-edit ang salita"}
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="wizard-progress word-progress" aria-label="Hakbang">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className={index <= step ? "active" : ""}
              aria-hidden="true"
            />
          ))}
        </div>

        {step === 0 && (
          <div className="wizard-grid">
            <Field label="Aralin *" wide>
              <select
                value={chapter}
                onChange={(event) => setChapter(event.target.value)}
              >
                <option value="">Pumili ng aralin</option>
                {chapterOptions.map((number) => (
                  <option key={number} value={String(number)}>
                    Aralin {number}
                  </option>
                ))}
              </select>
            </Field>
            <p className="field-note wide">
              Ang napiling aralin ay ilalagay sa bawat salita sa batch na ito.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="word-card-grid">
            {cards.map((card, index) => (
              <button
                type="button"
                className="word-batch-card"
                key={`${card.term}-${index}`}
                onClick={() => openDraft(index)}
              >
                <span className="chapter-pill">Aralin {card.kabanata}</span>
                <strong>{card.term}</strong>
                <span>{card.definition}</span>
                <small>I-click upang i-edit</small>
              </button>
            ))}
            <button
              type="button"
              className="word-batch-card add-card"
              onClick={() => openDraft()}
            >
              <span aria-hidden="true">＋</span>
              <strong>Magdagdag ng salita</strong>
            </button>
          </div>
        )}

        {step === 2 && (
          <WordDraftForm
            draft={draft}
            setDraftValue={setDraftValue}
            uploading={uploading}
            onUpload={handleUpload}
            audioUploading={audioUploading}
            onAudioUpload={handleAudioUpload}
          />
        )}

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          {step > 0 && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setError("");
                setStep((current) => current - 1);
              }}
            >
              Bumalik
            </button>
          )}
          {step === 0 && (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                if (!chapter) {
                  setError("Pumili ng aralin.");
                  return;
                }
                setError("");
                setStep(1);
              }}
            >
              Magpatuloy
            </button>
          )}
          {step === 1 && (
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={saveBatch}
            >
              {busy ? "Itinatala..." : "I-save ang batch"}
            </button>
          )}
          {step === 2 && (
            <button
              type="button"
              className="primary-button"
              disabled={audioUploading}
              onClick={confirmDraft}
            >
              Kumpirmahin ang salita
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function WordDraftForm({
  draft,
  setDraftValue,
  uploading,
  onUpload,
  audioUploading,
  onAudioUpload,
}) {
  return (
    <div className="form-grid">
      <Field label="term *">
        <input
          value={draft.term}
          onChange={(event) => setDraftValue("term", event.target.value)}
        />
      </Field>
      <Field label="definition *">
        <textarea
          value={draft.definition}
          onChange={(event) =>
            setDraftValue("definition", event.target.value)
          }
        />
      </Field>
      <Field label="Aralin *">
        <input
          type="number"
          min="2"
          max="45"
          value={draft.kabanata}
          disabled
        />
      </Field>
      <Field label="part_of_speech">
        <select
          value={draft.part_of_speech}
          onChange={(event) =>
            setDraftValue("part_of_speech", event.target.value)
          }
        >
          <option value="">Pumili</option>
          {PART_OF_SPEECH_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </Field>
      <Field label="synonyms">
        <input
          value={draft.synonyms}
          onChange={(event) =>
            setDraftValue("synonyms", event.target.value)
          }
        />
      </Field>
      <Field label="antonyms">
        <input
          value={draft.antonyms}
          onChange={(event) =>
            setDraftValue("antonyms", event.target.value)
          }
        />
      </Field>
      <Field label="sample_sentence" wide>
        <textarea
          value={draft.sample_sentence}
          onChange={(event) =>
            setDraftValue("sample_sentence", event.target.value)
          }
        />
      </Field>
      <Field label="audio_url" wide>
        <div className="upload-row">
          <label className="upload-button">
            {audioUploading ? "Ina-upload..." : "Upload MP3"}
            <input
              type="file"
              accept="audio/mpeg,audio/mp3,.mp3"
              onChange={onAudioUpload}
              disabled={audioUploading}
            />
          </label>
          {draft.audio_url && (
            <button
              type="button"
              className="secondary-button"
              disabled={audioUploading}
              onClick={() => setDraftValue("audio_url", "")}
            >
              Remove Audio
            </button>
          )}
        </div>
        {draft.audio_url && (
          <audio
            className="audio-preview"
            controls
            preload="none"
            src={draft.audio_url}
          />
        )}
      </Field>
      <Field label="image_url" wide>
        <div className="upload-row">
          <input
            value={draft.image_url}
            onChange={(event) =>
              setDraftValue("image_url", event.target.value)
            }
            placeholder="Cloudinary secure_url"
          />
          <label className="upload-button">
            {uploading ? "Ina-upload..." : "Upload"}
            <input type="file" accept="image/*" onChange={onUpload} />
          </label>
        </div>
        {draft.image_url && (
          <div className="image-preview">
            <img src={draft.image_url} alt="Preview" />
          </div>
        )}
      </Field>
    </div>
  );
}

function QuizEditWizard({ values, busy, onClose, onSave }) {
  const initialQuestions = useMemo(
    () => parseEditableQuizQuestions(values.questions),
    [values.questions],
  );
  const [name, setName] = useState(values.name || "");
  const [mode, setMode] = useState(values.mode || "multipleChoice");
  const [source, setSource] = useState(values.source || "freestyle");
  const [instructions, setInstructions] = useState(
    values.instructions || modeDescription(values.mode || "multipleChoice"),
  );
  const [groupType, setGroupType] = useState(
    values.group_type === "individual" ? "individual" : "group",
  );
  const [chapterNumber, setChapterNumber] = useState(
    values.kabanata_number == null ? "" : String(values.kabanata_number),
  );
  const [partNumber, setPartNumber] = useState(
    String(values.part_number || 1),
  );
  const [questions, setQuestions] = useState(initialQuestions.questions);
  const [error, setError] = useState(initialQuestions.error);

  const updateQuestion = (questionIndex, field, value) => {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex ? { ...question, [field]: value } : question,
      ),
    );
    setError("");
  };

  const updateOption = (questionIndex, optionIndex, value) => {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.map((option, currentOptionIndex) =>
                currentOptionIndex === optionIndex ? value : option,
              ),
            }
          : question,
      ),
    );
    setError("");
  };

  const addQuestion = () => {
    setQuestions((current) => [
      ...current,
      {
        prompt: "",
        answer: "",
        options: mode === "multipleChoice" ? ["", ""] : [],
      },
    ]);
    setError("");
  };

  const addOption = (questionIndex) => {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? { ...question, options: [...question.options, ""] }
          : question,
      ),
    );
    setError("");
  };

  const removeOption = (questionIndex, optionIndex) => {
    setQuestions((current) =>
      current.map((question, index) =>
        index === questionIndex
          ? {
              ...question,
              options: question.options.filter(
                (_, currentOptionIndex) => currentOptionIndex !== optionIndex,
              ),
            }
          : question,
      ),
    );
    setError("");
  };

  const validate = () => {
    if (!name.trim()) return "Ilagay ang pangalan ng pagsusulit.";
    if (!questions.length) return "Magdagdag ng kahit isang tanong.";
    for (const [index, question] of questions.entries()) {
      if (!question.prompt.trim() || !question.answer.trim()) {
        return `Punan ang tanong at tamang sagot sa Aytem ${index + 1}.`;
      }
      if (mode === "multipleChoice") {
        const options = question.options.map((option) => option.trim());
        if (options.length < 2 || options.some((option) => !option)) {
          return `Maglagay ng hindi bababa sa dalawang pagpipilian sa Aytem ${index + 1}.`;
        }
        if (!options.includes(question.answer.trim())) {
          return `Isama ang tamang sagot sa mga pagpipilian sa Aytem ${index + 1}.`;
        }
      }
    }
    if (
      groupType === "individual" &&
      (!Number.isInteger(Number(chapterNumber)) ||
        chapterNumber === "" ||
        Number(chapterNumber) < 2 ||
        Number(chapterNumber) > 45)
    ) {
      return "Pumili ng aralin mula 2 hanggang 45.";
    }
    if (
      groupType === "group" &&
      ![1, 2, 3].includes(Number(partNumber))
    ) {
      return "Pumili ng wastong bahagi para sa pangkatang gawain.";
    }
    if (!instructions.trim()) return "Ilagay ang panuto ng gawain.";
    return "";
  };

  const submit = (event) => {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    onSave({
      ...values,
      name: name.trim(),
      mode,
      source,
      instructions: instructions.trim(),
      group_type: groupType,
      kabanata_number:
        groupType === "individual" ? Number(chapterNumber) : "",
      part_number: Number(partNumber),
      questions: JSON.stringify(
        questions.map((question) => ({
          ...question,
          prompt: question.prompt.trim(),
          answer: question.answer.trim(),
          options: question.options.map((option) => option.trim()),
        })),
      ),
    });
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal quiz-edit-modal" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">I-edit ang pagsusulit</p>
            <h2>{values.name || "Pangkatang Gawain"}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={submit}>
          <div className="form-grid">
            <Field label="Pangalan ng pagsusulit *" wide>
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Uri ng pagsusulit *">
              <select value={mode} onChange={(event) => setMode(event.target.value)}>
                {QUIZ_MODES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Paraan ng pagbubuo *">
              <select
                value={source}
                onChange={(event) => setSource(event.target.value)}
              >
                {QUIZ_SOURCES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
                {source === "kabanataQuiz" && (
                  <option value="kabanataQuiz">
                    Pagsusulit sa Aralin (lumang record)
                  </option>
                )}
              </select>
            </Field>
            <Field label="Panuto *" wide>
              <textarea
                rows="3"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
              />
            </Field>
            <Field label="Uri ng gawain *">
              <select
                value={groupType}
                onChange={(event) => setGroupType(event.target.value)}
              >
                <option value="individual">Indibidwal</option>
                <option value="group">Pangkatang Gawain</option>
              </select>
            </Field>
            {groupType === "individual" ? (
              <Field label="Aralin *">
                <input
                  type="number"
                  min="2"
                  max="45"
                  value={chapterNumber}
                  onChange={(event) => setChapterNumber(event.target.value)}
                />
              </Field>
            ) : (
              <Field label="Pangkat / bahagi *">
                <select
                  value={partNumber}
                  onChange={(event) => setPartNumber(event.target.value)}
                >
                  {[1, 2, 3].map((part) => (
                    <option key={part} value={String(part)}>
                      {partLabel(part)} Bahagi
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          <div className="quiz-edit-questions">
            <div className="quiz-edit-questions-heading">
              <div>
                <h3>Mga tanong</h3>
                <p>
                  I-edit ang tanong at tamang sagot. Para sa Maraming
                  Pagpipilian, isama ang tamang sagot sa mga pagpipilian.
                </p>
              </div>
              <span className="mini-badge">{questions.length} aytem</span>
            </div>
            {error && initialQuestions.error && questions.length === 0 && (
              <p className="form-error">{error}</p>
            )}
            {questions.map((question, questionIndex) => (
              <article className="question-entry" key={questionIndex}>
                <div className="question-entry-header">
                  <strong>Aytem {questionIndex + 1}</strong>
                  <button
                    type="button"
                    className="text-danger"
                    onClick={() => {
                      setQuestions((current) =>
                        current.filter((_, index) => index !== questionIndex),
                      );
                      setError("");
                    }}
                  >
                    Alisin
                  </button>
                </div>
                <Field label="Tanong / pahiwatig *">
                  <textarea
                    rows="2"
                    value={question.prompt}
                    onChange={(event) =>
                      updateQuestion(questionIndex, "prompt", event.target.value)
                    }
                  />
                </Field>
                <Field label="Tamang sagot *">
                  <input
                    value={question.answer}
                    onChange={(event) =>
                      updateQuestion(questionIndex, "answer", event.target.value)
                    }
                  />
                </Field>
                {mode === "multipleChoice" && (
                  <div className="quiz-edit-options">
                    <strong>Mga pagpipilian</strong>
                    {question.options.map((option, optionIndex) => (
                      <div className="quiz-edit-option" key={optionIndex}>
                        <Field label={`Pagpipilian ${optionIndex + 1}`}>
                          <input
                            value={option}
                            onChange={(event) =>
                              updateOption(
                                questionIndex,
                                optionIndex,
                                event.target.value,
                              )
                            }
                          />
                        </Field>
                        <button
                          type="button"
                          className="text-danger"
                          aria-label={`Alisin ang pagpipilian ${optionIndex + 1}`}
                          onClick={() => removeOption(questionIndex, optionIndex)}
                        >
                          Alisin
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => addOption(questionIndex)}
                    >
                      ＋ Magdagdag ng pagpipilian
                    </button>
                  </div>
                )}
              </article>
            ))}
            <button
              type="button"
              className="secondary-button"
              onClick={addQuestion}
            >
              ＋ Magdagdag ng tanong
            </button>
          </div>

          {error && !(initialQuestions.error && questions.length === 0) && (
            <p className="form-error">{error}</p>
          )}
          <p className="field-note">
            Nakatakda ang quiz origin sa admin; makikita ito bilang Pangkatang
            Gawain sa app.
          </p>
          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Kanselahin
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? "Itinatala..." : "I-save ang mga pagbabago"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function parseEditableQuizQuestions(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    if (!Array.isArray(parsed)) {
      throw new Error("Ang tala ng tanong ay hindi listahan.");
    }
    return {
      questions: parsed.map((question) => {
        if (!question || typeof question !== "object" || Array.isArray(question)) {
          throw new Error("May tanong na hindi mabasa.");
        }
        return {
          ...question,
          prompt: typeof question.prompt === "string" ? question.prompt : "",
          answer: typeof question.answer === "string" ? question.answer : "",
          options: Array.isArray(question.options)
            ? question.options.map((option) => String(option))
            : [],
        };
      }),
      error: "",
    };
  } catch {
    return {
      questions: [],
      error:
        "Hindi mabasa ang kasalukuyang mga tanong. Maaari kang magdagdag muli ng mga tanong sa ibaba.",
    };
  }
}

function ChapterForm({ form, setValue, uploading, onUpload }) {
  return (
    <div className="form-grid">
      <Field label="Aralin number *" wide>
        <input
          type="number"
          min="2"
          max="45"
          value={form.number}
          onChange={(event) => setValue("number", event.target.value)}
        />
      </Field>
      <Field label="title *" wide>
        <input
          value={form.title}
          onChange={(event) => setValue("title", event.target.value)}
        />
      </Field>
      <Field label="description *" wide>
        <textarea
          rows="5"
          value={form.description}
          onChange={(event) => setValue("description", event.target.value)}
        />
      </Field>
      <Field label="image_url" wide>
        <div className="upload-row">
          <input
            value={form.image_url}
            onChange={(event) => setValue("image_url", event.target.value)}
            placeholder="Cloudinary secure_url"
          />
          <label className="upload-button">
            {uploading ? "Ina-upload..." : "Upload"}
            <input type="file" accept="image/*" onChange={onUpload} />
          </label>
        </div>
        {form.image_url && (
          <div className="image-preview">
            <img src={form.image_url} alt="Preview" />
          </div>
        )}
      </Field>
    </div>
  );
}

function MaterialForm({ form, setValue, uploading, onUpload }) {
  return (
    <div className="form-grid">
      <Field label="Pamagat *" wide>
        <input
          value={form.title}
          onChange={(event) => setValue("title", event.target.value)}
        />
      </Field>
      <Field label="Paglalarawan" wide>
        <textarea
          rows="4"
          value={form.description}
          onChange={(event) => setValue("description", event.target.value)}
        />
      </Field>
      <Field label="PDF file *" wide>
        <div className="upload-row">
          <input value={form.file_name} readOnly placeholder="Pumili ng PDF file" />
          <label className="upload-button">
            {uploading ? "Ina-upload..." : form.file_url ? "Palitan ang PDF" : "Mag-upload ng PDF"}
            <input type="file" accept="application/pdf,.pdf" onChange={onUpload} />
          </label>
        </div>
        {form.file_url && (
          <p className="field-note">
            Naka-upload na. Magbabago ang file sa app kapag nag-sync ang mga user.
          </p>
        )}
      </Field>
    </div>
  );
}

function QuizCreateWizard({
  wordRecords,
  chapterRecords,
  busy,
  onClose,
  onSave,
}) {
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState("");
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [source, setSource] = useState("freestyle");
  const [groupType, setGroupType] = useState("individual");
  const [partNumber, setPartNumber] = useState("1");
  const [kabanataNumber, setKabanataNumber] = useState("");
  const [count, setCount] = useState(5);
  const [selectedWordIds, setSelectedWordIds] = useState([]);
  const [wordQuery, setWordQuery] = useState("");
  const [entries, setEntries] = useState([
    { term: "", definition: "" },
    { term: "", definition: "" },
  ]);
  const [error, setError] = useState("");

  const availableWords = useMemo(
    () =>
      wordRecords.filter(
        (word) =>
          word.term &&
          word.definition &&
          word.is_deleted !== true,
      ),
    [wordRecords],
  );

  const placementWords = useMemo(
    () =>
      groupType === "individual" && kabanataNumber
        ? availableWords.filter(
            (word) => String(word.kabanata) === String(kabanataNumber),
          )
        : availableWords,
    [availableWords, groupType, kabanataNumber],
  );

  const filteredWords = useMemo(() => {
    const needle = wordQuery.trim().toLowerCase();
    if (!needle) return placementWords;
    return placementWords.filter((word) =>
      `${word.term} ${word.definition}`.toLowerCase().includes(needle),
    );
  }, [placementWords, wordQuery]);

  const chapterOptions = useMemo(
    () => {
      const chapterNumbers = chapterRecords.length
        ? chapterRecords.map((chapter) => chapter.number)
        : availableWords.map((word) => word.kabanata);
      return [...new Set(chapterNumbers)]
        .map(Number)
        .filter((number) => Number.isInteger(number) && number >= 2 && number <= 45)
        .sort((a, b) => a - b);
    },
    [availableWords, chapterRecords],
  );

  const selectMode = (value) => {
    setMode(value);
    setName(quizModeLabel(value));
    setInstructions(modeDescription(value));
    setError("");
    setStep(1);
  };

  const selectGroupType = (value) => {
    setGroupType(value);
    setSelectedWordIds([]);
    setError("");
  };

  const selectChapter = (value) => {
    setKabanataNumber(value);
    setSelectedWordIds([]);
    setError("");
  };

  const setEntry = (index, field, value) =>
    setEntries((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry,
      ),
    );

  const toggleWord = (id) => {
    setSelectedWordIds((current) =>
      current.includes(id)
        ? current.filter((currentId) => currentId !== id)
        : [...current, id],
    );
  };

  const validateStep = () => {
    if (step === 1) {
      if (!name.trim()) return "Kailangan ang pangalan ng gawain.";
      if (!instructions.trim()) return "Ilagay ang panuto ng gawain.";
      if (groupType === "individual" && !kabanataNumber) {
        return "Pumili ng aralin para sa indibidwal na gawain.";
      }
    }
    if (step === 2) {
      if (!source) return "Pumili ng paraan ng pagbubuo.";
    }
    if (step === 3) {
      if (
        mode === "multipleChoice" &&
        source !== "freestyle" &&
        placementWords.length < 2
      ) {
        return "Kailangan ng hindi bababa sa dalawang salita sa napiling gawain para sa Maraming Pagpipilian.";
      }
      if (source === "freestyle") {
        const minimum = mode === "multipleChoice" ? 2 : 1;
        if (entries.length < minimum) {
          return `Dapat may ${minimum} salita o higit pa.`;
        }
        if (
          entries.some(
            (entry) =>
              !entry.term.trim() || !entry.definition.trim(),
          )
        ) {
          return "Punan ang salita at kahulugan ng bawat aytem.";
        }
      }
      if (source === "chooseWords") {
        if (
          !Number.isInteger(Number(count)) ||
          Number(count) < 1 ||
          Number(count) > placementWords.length ||
          selectedWordIds.length !== Number(count)
        ) {
          return `Pumili ng eksaktong ${count} salita.`;
        }
      }
      if (source === "randomWords") {
        if (
          !Number.isInteger(Number(count)) ||
          Number(count) < 1 ||
          Number(count) > placementWords.length
        ) {
          return `Pumili ng bilang mula 1 hanggang ${placementWords.length}.`;
        }
      }
    }
    return "";
  };

  const continueWizard = () => {
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    setStep((current) => current + 1);
  };

  const questions = useMemo(
    () =>
      buildQuizQuestions({
        mode,
        source,
        entries,
        selectedWordIds,
        count: Number(count),
        availableWords: placementWords,
      }),
    [mode, source, entries, selectedWordIds, count, placementWords],
  );

  const save = () => {
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (questions.length === 0) {
      setError("Walang tanong na mabubuo.");
      return;
    }
    onSave({
      id: "",
      name: name.trim(),
      mode,
      source,
      instructions: instructions.trim(),
      group_type: groupType,
      part_number: partNumber,
      kabanata_number: groupType === "individual" ? kabanataNumber : "",
      questions: JSON.stringify(questions),
    });
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal quiz-wizard" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <p className="eyebrow">Bagong Gawain</p>
            <h2>
              {step === 0
                ? "Piliin ang uri ng pagsusulit"
                : step === 1
                  ? "Mga detalye ng gawain"
                  : step === 2
                    ? "Paraan ng pagbubuo"
                    : step === 3
                      ? "Buuin ang mga tanong"
                      : "Pangkalahatang pagsusuri"}
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="wizard-progress" aria-label={`Hakbang ${step + 1} ng 5`}>
          {[0, 1, 2, 3, 4].map((index) => (
            <span
              key={index}
              className={index <= step ? "active" : ""}
              aria-hidden="true"
            />
          ))}
        </div>

        {step === 0 && (
          <div className="mode-grid">
            {QUIZ_MODES.map(([value, label]) => (
              <button
                type="button"
                key={value}
                className="mode-card"
                onClick={() => selectMode(value)}
              >
                <strong>{label}</strong>
                <span>{modeDescription(value)}</span>
              </button>
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="wizard-grid">
            <Field label="Pangalan ng gawain *" wide>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Hal. Mga Salita sa Aralin 2"
              />
            </Field>
            <Field label="Panuto *" wide>
              <textarea
                rows="3"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
              />
            </Field>
            <div className="field wide">
              <span>Uri ng gawain *</span>
              <div className="placement-options">
                {[
                  ["individual", "Indibidwal"],
                  ["group", "Pangkatang Gawain"],
                ].map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    className={
                      groupType === value
                        ? "source-card placement-card active"
                        : "source-card placement-card"
                    }
                    aria-pressed={groupType === value}
                    onClick={() => selectGroupType(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {groupType === "individual" ? (
              <Field label="Aralin *" wide>
                <select
                  value={kabanataNumber}
                  onChange={(event) => selectChapter(event.target.value)}
                >
                  <option value="">Pumili ng aralin</option>
                  {chapterOptions.map((chapter) => (
                    <option key={chapter} value={String(chapter)}>
                      Aralin {chapter}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Field label="Pangkat / bahagi *" wide>
                <select
                  value={partNumber}
                  onChange={(event) => setPartNumber(event.target.value)}
                >
                  {[1, 2, 3].map((part) => (
                    <option key={part} value={String(part)}>
                      {partLabel(part)} Bahagi
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="source-grid">
              {QUIZ_SOURCES.map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={source === value ? "source-card active" : "source-card"}
                  onClick={() => {
                    setSource(value);
                    setError("");
                  }}
                >
                  {label}
                </button>
              ))}
          </div>
        )}

        {step === 3 && (
          <QuizSourceStep
            source={source}
            mode={mode}
            entries={entries}
            setEntry={setEntry}
            addEntry={() =>
              setEntries((current) => [
                ...current,
                { term: "", definition: "" },
              ])
            }
            removeEntry={(index) =>
              setEntries((current) =>
                current.filter((_, entryIndex) => entryIndex !== index),
              )
            }
            count={count}
            setCount={setCount}
            selectedWordIds={selectedWordIds}
            toggleWord={toggleWord}
            wordQuery={wordQuery}
            setWordQuery={setWordQuery}
            filteredWords={filteredWords}
            availableWords={placementWords}
          />
        )}

        {step === 4 && (
          <div className="review-card">
            <p>
              <span>Uri</span>
              <strong>{quizModeLabel(mode)}</strong>
            </p>
            <p>
              <span>Paraan</span>
              <strong>{quizSourceLabel(source)}</strong>
            </p>
            <p>
              <span>Pangalan</span>
              <strong>{name.trim()}</strong>
            </p>
            <p>
              <span>Panuto</span>
              <strong>{instructions.trim()}</strong>
            </p>
            <p>
              <span>Dami</span>
              <strong>{questions.length} aytem</strong>
            </p>
            <p>
              <span>Uri ng gawain</span>
              <strong>
                {groupType === "individual"
                  ? `Indibidwal · Aralin ${kabanataNumber}`
                  : `Pangkatang Gawain · ${partLabel(partNumber)} Bahagi`}
              </strong>
            </p>
          </div>
        )}

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          {step > 0 && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                setError("");
                setStep((current) => current - 1);
              }}
            >
              Bumalik
            </button>
          )}
          {step < 4 ? (
            <button
              type="button"
              className="primary-button"
              onClick={continueWizard}
            >
              Magpatuloy
            </button>
          ) : (
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={save}
            >
              {busy ? "Itinatala..." : "I-save ang pagsusulit"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function QuizSourceStep({
  source,
  mode,
  entries,
  setEntry,
  addEntry,
  removeEntry,
  count,
  setCount,
  selectedWordIds,
  toggleWord,
  wordQuery,
  setWordQuery,
  filteredWords,
  availableWords,
}) {
  if (source === "freestyle") {
    const minimum = mode === "multipleChoice" ? 2 : 1;
    return (
      <div className="question-editor">
        {entries.map((entry, index) => (
          <div className="question-entry" key={index}>
            <div className="question-entry-header">
              <strong>Salita {index + 1}</strong>
              {entries.length > minimum && (
                <button
                  type="button"
                  className="text-danger"
                  onClick={() => removeEntry(index)}
                >
                  Alisin
                </button>
              )}
            </div>
            <Field label="Salita o sagot">
              <input
                value={entry.term}
                onChange={(event) =>
                  setEntry(index, "term", event.target.value)
                }
              />
            </Field>
            <Field label="Kahulugan o pahiwatig">
              <textarea
                value={entry.definition}
                onChange={(event) =>
                  setEntry(index, "definition", event.target.value)
                }
              />
            </Field>
          </div>
        ))}
        <button type="button" className="secondary-button" onClick={addEntry}>
          ＋ Magdagdag ng salita
        </button>
      </div>
    );
  }

  if (source === "chooseWords") {
    return (
      <div className="wizard-grid">
        <Field label="Bilang ng salita" wide>
          <input
            type="number"
            min="1"
            max={availableWords.length}
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </Field>
        <Field label="Maghanap sa talahuluganan" wide>
          <input
            value={wordQuery}
            onChange={(event) => setWordQuery(event.target.value)}
            placeholder="Salita o kahulugan..."
          />
        </Field>
        <div className="word-picker wide">
          {filteredWords.map((word) => (
            <button
              type="button"
              key={word.firestore_id || word.id}
              className={
                selectedWordIds.includes(word.id)
                  ? "word-choice active"
                  : "word-choice"
              }
              onClick={() => toggleWord(word.id)}
            >
              <strong>{word.term}</strong>
              <span>{word.definition}</span>
            </button>
          ))}
          {filteredWords.length === 0 && (
            <p className="field-note">Walang salitang tumutugma.</p>
          )}
        </div>
        <p className="field-note wide">
          Napili: {selectedWordIds.length} / {count}
        </p>
      </div>
    );
  }

  if (source === "randomWords") {
    return (
      <div className="wizard-grid">
        <Field label="Bilang ng salita" wide>
          <input
            type="number"
            min="1"
            max={availableWords.length}
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
        </Field>
        <p className="field-note wide">
          May {availableWords.length} salitang maaaring piliin nang sapalaran.
        </p>
      </div>
    );
  }

  return null;
}

function buildQuizQuestions({
  mode,
  source,
  entries,
  selectedWordIds,
  count,
  availableWords,
}) {
  let words = [];
  if (source === "freestyle") {
    words = entries
      .filter((entry) => entry.term.trim() && entry.definition.trim())
      .map((entry) => ({
        term: entry.term.trim(),
        definition: entry.definition.trim(),
      }));
  } else if (source === "chooseWords") {
    words = availableWords.filter((word) =>
      selectedWordIds.includes(word.id),
    );
  } else if (source === "randomWords") {
    words = shuffle([...availableWords]).slice(0, count);
  }

  return words.map((word) => {
    const term = word.term.trim();
    const definition = word.definition.trim();
    if (mode === "flashcards") {
      return { prompt: term, answer: definition, options: [] };
    }
    if (mode === "identification") {
      return { prompt: definition, answer: term, options: [] };
    }
    if (mode === "fillInTheBlank") {
      return {
        prompt: fillInTheBlankPrompt(word.sample_sentence, term, definition),
        answer: term,
        options: [],
      };
    }
    const distractors = shuffle(
      availableWords
        .filter((candidate) => candidate.term !== term)
        .map((candidate) => candidate.term.trim())
        .filter(Boolean),
    ).slice(0, 3);
    return {
      prompt: definition,
      answer: term,
      options: shuffle([term, ...distractors]),
    };
  });
}

function fillInTheBlankPrompt(sampleSentence, term, definition) {
  const sentence = typeof sampleSentence === "string" ? sampleSentence.trim() : "";
  const termIndex = sentence.toLowerCase().indexOf(term.toLowerCase());
  if (termIndex >= 0) {
    return `${sentence.slice(0, termIndex)}_____${sentence.slice(
      termIndex + term.length,
    )}`;
  }
  return `${definition}\n\n_____`;
}

function shuffle(values) {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

function modeDescription(mode) {
  return mode === "multipleChoice"
    ? "Pumili ng tamang sagot mula sa mga pagpipilian."
    : mode === "identification"
      ? "I-type ang tamang salita mula sa kahulugan."
      : mode === "fillInTheBlank"
        ? "Punan ang patlang sa pangungusap gamit ang tamang salita."
        : "Tingnan ang salita at baliktarin ang kard.";
}

function AnnouncementForm({ form, setValue }) {
  return (
    <div className="form-grid">
      <Field label="title *" wide>
        <input
          value={form.title}
          onChange={(event) => setValue("title", event.target.value)}
        />
      </Field>
      <Field label="body *" wide>
        <textarea
          rows="6"
          value={form.body}
          onChange={(event) => setValue("body", event.target.value)}
        />
      </Field>
      <Field label="type" wide>
        <select
          value={form.type}
          onChange={(event) => setValue("type", event.target.value)}
        >
          <option value="info">Info</option>
          <option value="update">Update</option>
          <option value="warning">Warning</option>
          <option value="event">Event</option>
        </select>
      </Field>
    </div>
  );
}

function Field({ label, wide = false, children }) {
  return (
    <label className={wide ? "field wide" : "field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function LockQuizDialog({ quiz, busy, onCancel, onConfirm }) {
  const unlocking = quiz.is_locked === true;
  return (
    <div className="modal-backdrop" role="presentation">
      <div className="confirm-dialog" role="dialog" aria-modal="true">
        <p className="eyebrow">Quiz lock</p>
        <h2>{unlocking ? "I-unlock ang pagsusulit?" : "I-lock ang pagsusulit?"}</h2>
        <p>
          {unlocking
            ? "Muli nitong mabubuksan ang pagsusulit sa mga gumagamit."
            : "Hindi na mabubuksan ang pagsusulit sa Mga Gawain habang naka-lock."}
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Kanselahin
          </button>
          <button
            type="button"
            className={unlocking ? "primary-button" : "danger-button"}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy
              ? "Isinasagawa..."
              : unlocking
                ? "I-unlock"
                : "I-lock"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({ busy, onCancel, onConfirm }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <div className="confirm-dialog" role="dialog" aria-modal="true">
        <p className="eyebrow">Soft delete</p>
        <h2>Burahin ang record?</h2>
        <p>
          Ilalagay sa <strong>is_deleted: true</strong>. Hindi ito permanenteng
          tatanggalin.
        </p>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Kanselahin
          </button>
          <button
            type="button"
            className="danger-button"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Binubura..." : "Burahin"}
          </button>
        </div>
      </div>
    </div>
  );
}

function modalTitle(kind) {
  return kind === "words"
    ? "Dictionary entry"
    : kind === "quizzes"
      ? "Admin-curated quiz"
      : kind === "chapters"
        ? "Aralin"
        : kind === "materials"
          ? "PDF na Materyal"
      : "Notification announcement";
}

function quizModeLabel(value) {
  return QUIZ_MODES.find(([mode]) => mode === value)?.[1] || value;
}

function quizSourceLabel(value) {
  if (value === "kabanataQuiz") return "Pagsusulit sa Aralin (lumang record)";
  return QUIZ_SOURCES.find(([source]) => source === value)?.[1] || value;
}

function partLabel(value) {
  const part = Number(value);
  if (part === 1) return "Unang";
  if (part === 2) return "Ikalawang";
  if (part === 3) return "Ikatlong";
  return "Unang";
}

function questionCount(value) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function parseQuizProgressDetails(value) {
  try {
    const parsed = JSON.parse(value || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function progressRecordTimestamp(record) {
  const value = record.completed_at || record.started_at;
  if (!value) return 0;
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function progressRecordDuration(record) {
  if (record.record_type === "quiz_result") {
    return Number(
      parseQuizProgressDetails(record.details).durationSeconds,
    ) || 0;
  }
  return Number(record.duration_seconds) || 0;
}

function progressRecordMatches(record, query) {
  if (!query) return true;
  const details =
    record.record_type === "quiz_result"
      ? parseQuizProgressDetails(record.details)
      : {};
  const answers = Array.isArray(details.questions)
    ? details.questions
        .flatMap((answer) => [
          answer.prompt,
          answer.selectedAnswer,
          answer.answer,
        ])
        .join(" ")
    : "";
  const searchable = [
    record.name,
    record.category,
    record.score,
    record.max_score,
    details.kabanata,
    record.aralin_number,
    formatProgressDateTime(record.completed_at || record.started_at),
    answers,
  ]
    .filter((value) => value != null)
    .join(" ")
    .toLowerCase();
  return searchable.includes(query);
}

function compareProgressRecords(a, b, sortBy) {
  if (sortBy === "oldest") {
    return progressRecordTimestamp(a) - progressRecordTimestamp(b);
  }
  if (sortBy === "longest") {
    return progressRecordDuration(b) - progressRecordDuration(a);
  }
  if (sortBy === "lesson") {
    const lessonA = Number(
      a.record_type === "quiz_result"
        ? parseQuizProgressDetails(a.details).kabanata
        : a.aralin_number,
    ) || 0;
    const lessonB = Number(
      b.record_type === "quiz_result"
        ? parseQuizProgressDetails(b.details).kabanata
        : b.aralin_number,
    ) || 0;
    return lessonA - lessonB || progressRecordTimestamp(b) - progressRecordTimestamp(a);
  }
  return progressRecordTimestamp(b) - progressRecordTimestamp(a);
}

function formatProgressDuration(value) {
  if (value == null || value === "") return "—";
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;
  if (hours) return `${hours} hr ${minutes} min`;
  if (minutes) return `${minutes} min ${remainingSeconds} seg`;
  return `${remainingSeconds} seg`;
}

function formatProgressDateTime(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("fil-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function formatTimestamp(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("fil-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onLogin(email.trim(), password);
    } catch (loginError) {
      setError(loginError.message || "Hindi makapag-login.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <img src={adarnaLogo} alt="TalaAdarna" />
          <div>
            <p className="eyebrow">Admin Console</p>
            <h1>TalaAdarna</h1>
          </div>
        </div>
        <img
          className="login-banner"
          src={adarnaBanner}
          alt="TalaAdarna"
        />
        <form className="login-form" onSubmit={submit}>
          <h2>Mag-login</h2>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="password-input-wrap">
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                className="password-visibility"
                type="button"
                aria-label={showPassword ? "Itago ang password" : "Ipakita ang password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8" />
                    <path d="M9.9 5.2A10.8 10.8 0 0112 5c5.2 0 8.5 4.5 9.5 7-.4 1-1.2 2.2-2.4 3.4M6.2 6.2C3.9 7.7 2.8 9.7 2.5 12c.5 1.2 3.8 7 9.5 7 1.1 0 2.1-.2 3-.6" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M2.5 12S5.8 5 12 5s9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Nagla-login..." : "Mag-login"}
          </button>
        </form>
      </section>
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        setUser(currentUser);
        setAuthLoading(false);
      },
      (error) => {
        setAuthLoading(false);
        setAuthNotice(error.message || "Hindi ma-verify ang admin session.");
      },
    );
    return unsubscribe;
  }, []);

  const handleLogin = async (email, password) => {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    setAuthNotice("");
    try {
      await createAdminLog({
        action: "login",
        entity: "auth",
        details: credential.user.email,
      });
    } catch (error) {
      setAuthNotice(
        `Naka-login ka, pero hindi naitala ang admin log: ${error.message || "Hindi alam ang error."}`,
      );
    }
  };

  if (authLoading) {
    return <LoadingState />;
  }

  if (user) {
    return (
      <Dashboard
        user={user}
        onLogout={() => setUser(null)}
        initialNotice={authNotice}
      />
    );
  }

  return <LoginScreen onLogin={handleLogin} />;
}

export default App;
