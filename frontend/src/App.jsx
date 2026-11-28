import { useEffect, useMemo, useState } from "react";

import axios from "axios";

import {

  Activity, AlertCircle, ArrowDownToLine, ArrowRight, BarChart3,

  CheckCircle2, ChevronDown, CircleHelp, Clock3, Database,

  FileSpreadsheet, FileUp, History, Home, LogOut, Menu,

  Search, ShieldCheck, Sparkles, Trash2, User, UserPlus,

  X, Zap, LoaderCircle

} from "lucide-react";

import { Bar, Doughnut } from "react-chartjs-2";

import {

  Chart as ChartJS, CategoryScale, LinearScale, BarElement,

  ArcElement, Tooltip, Legend

} from "chart.js";

import "./App.css";



ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);



const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";



const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {

  const token = localStorage.getItem("cleanslate_token");

  if (token) config.headers.Authorization = `Bearer ${token}`;

  return config;

});



function getError(error) {

  return error.response?.data?.message ||

    error.response?.data?.detail ||

    error.message ||

    "Something went wrong. Please try again.";

}



function AuthScreen({ onAuthenticated }) {

  const [mode, setMode] = useState("login");

  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });

  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");



  const update = (key, value) => setForm((old) => ({ ...old, [key]: value }));



  async function submit(event) {

    event.preventDefault();

    setError("");



    if (mode === "register" && form.password !== form.confirmPassword) {

      setError("Passwords do not match.");

      return;

    }

    if (form.password.length < 6) {

      setError("Password must contain at least 6 characters.");

      return;

    }



    setBusy(true);

    try {

      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";

      const payload = mode === "login"

        ? { email: form.email, password: form.password }

        : { name: form.name, email: form.email, password: form.password };



      const response = await api.post(endpoint, payload);

      const token = response.data.token || response.data.accessToken;

      const user = response.data.user || response.data.profile;



      if (!token) throw new Error("The server did not return an authentication token.");

      localStorage.setItem("cleanslate_token", token);

      onAuthenticated(user || null);

    } catch (err) {

      setError(getError(err));

    } finally {

      setBusy(false);

    }

  }



  return (

    <main className="auth-layout">

      <section className="auth-showcase">

        <div className="brand brand-light">

          <span className="brand-mark"><Sparkles size={21} /></span>

          <span>CleanSlate</span>

        </div>

        <div className="showcase-content">

          <span className="eyebrow">INTELLIGENT DATA WORKSPACE</span>

          <h1>Make your data<br /><span>clean, clear, useful.</span></h1>

          <p>Clean, validate and understand your datasets with one simple workspace.</p>

          <div className="showcase-points">

            <div><CheckCircle2 size={18} /> Automated data cleaning</div>

            <div><CheckCircle2 size={18} /> Data quality insights</div>

            <div><CheckCircle2 size={18} /> Clear analytics and reports</div>

          </div>

        </div>

        <div className="showcase-footer">Clean data. Better decisions.</div>

      </section>



      <section className="auth-panel">

        <div className="auth-mobile-brand brand">

          <span className="brand-mark"><Sparkles size={20} /></span>

          <span>CleanSlate</span>

        </div>

        <div className="auth-card">

          <div className="auth-icon">{mode === "login" ? <User size={23} /> : <UserPlus size={23} />}</div>

          <span className="eyebrow">{mode === "login" ? "WELCOME BACK" : "GET STARTED"}</span>

          <h2>{mode === "login" ? "Sign in to CleanSlate" : "Create your account"}</h2>

          <p className="muted">{mode === "login" ? "Enter your details to access your workspace." : "Create an account to start working with your data."}</p>



          <form onSubmit={submit} className="auth-form">

            {mode === "register" && (

              <label>Full name

                <input value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="Your name" required autoComplete="name" />

              </label>

            )}

            <label>Email address

              <input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} placeholder="you@example.com" required autoComplete="email" />

            </label>

            <label>Password

              <input type="password" value={form.password} onChange={(e) => update("password", e.target.value)} placeholder="Enter your password" required autoComplete={mode === "login" ? "current-password" : "new-password"} />

            </label>

            {mode === "register" && (

              <label>Confirm password

                <input type="password" value={form.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} placeholder="Re-enter your password" required autoComplete="new-password" />

              </label>

            )}

            {error && <div className="alert alert-error"><AlertCircle size={17} />{error}</div>}

            <button className="primary-btn auth-submit" disabled={busy}>

              {busy ? <LoaderCircle className="spin" size={18} /> : null}

              {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}

              {!busy && <ArrowRight size={18} />}

            </button>

          </form>



          <div className="auth-switch">

            {mode === "login" ? "Don't have an account?" : "Already have an account?"}

            <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>

              {mode === "login" ? "Create account" : "Sign in"}

            </button>

          </div>

          <p className="auth-security"><ShieldCheck size={15} /> Your account is protected with secure authentication.</p>

        </div>

      </section>

    </main>

  );

}



function StatCard({ icon: Icon, label, value, note, tone = "blue" }) {

  return (

    <div className="stat-card">

      <div className={`stat-icon ${tone}`}><Icon size={20} /></div>

      <div className="stat-label">{label}</div>

      <div className="stat-value">{value ?? "—"}</div>

      {note && <div className="stat-note">{note}</div>}

    </div>

  );

}



function UploadPanel({ onAnalyze, busy }) {

  const [file, setFile] = useState(null);

  const [dragging, setDragging] = useState(false);



  function acceptFile(candidate) {

    if (!candidate) return;

    const valid = /\.(csv|xlsx|xls)$/i.test(candidate.name);

    if (!valid) {

      alert("Please choose a CSV, XLSX or XLS file.");

      return;

    }

    setFile(candidate);

  }



  return (

    <div className="upload-panel">

      <div className="section-heading">

        <div><span className="eyebrow">START HERE</span><h3>Upload your dataset</h3></div>

        <span className="file-limit">CSV · XLSX · XLS · Max 25 MB</span>

      </div>

      <label

        className={`drop-zone ${dragging ? "dragging" : ""}`}

        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}

        onDragLeave={() => setDragging(false)}

        onDrop={(e) => { e.preventDefault(); setDragging(false); acceptFile(e.dataTransfer.files[0]); }}

      >

        <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => acceptFile(e.target.files[0])} />

        <span className="upload-icon"><FileUp size={27} /></span>

        <strong>{file ? file.name : "Choose a file or drag it here"}</strong>

        <span>{file ? `${(file.size / 1024).toFixed(1)} KB · Ready to analyze` : "Upload your CSV or Excel dataset to begin"}</span>

        <span className="browse-link">{file ? "Choose another file" : "Browse files"}</span>

      </label>

      <button className="primary-btn analyze-btn" disabled={!file || busy} onClick={() => onAnalyze(file)}>

        {busy ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}

        {busy ? "Analyzing dataset..." : "Analyze dataset"}

      </button>

    </div>

  );

}



function ResultPanel({ result, onCompare, onClean, busy }) {

  if (!result) return (

    <div className="empty-state">

      <div className="empty-icon"><FileSpreadsheet size={28} /></div>

      <h3>No dataset analyzed yet</h3>

      <p>Upload a dataset above and select Analyze dataset to see its quality report.</p>

    </div>

  );



  const a = result.analysis || result.before || {};

  const missing = a.missing_values || {};

  const missingTotal = Object.values(missing).reduce((sum, n) => sum + Number(n || 0), 0);

  const missingLabels = Object.keys(missing);

  const missingValues = Object.values(missing).map(Number);



  return (

    <div className="results-area">

      <div className="result-title-row">

        <div><span className="eyebrow">ANALYSIS REPORT</span><h3>{result.filename || "Dataset results"}</h3></div>

        <span className="status-pill"><CheckCircle2 size={14} /> Analysis complete</span>

      </div>

      <div className="stats-grid">

        <StatCard icon={Database} label="Total rows" value={a.total_rows ?? result.rows_before} note="Dataset records" />

        <StatCard icon={BarChart3} label="Total columns" value={a.total_columns} note="Dataset fields" tone="purple" />

        <StatCard icon={AlertCircle} label="Missing values" value={missingTotal} note="Values requiring attention" tone="orange" />

        <StatCard icon={CopyIcon} label="Duplicate rows" value={a.duplicate_rows ?? "—"} note="Repeated records" tone="green" />

      </div>

      <div className="report-grid">

        <div className="report-card">

          <h4>Missing values by column</h4>

          {missingLabels.length ? (

            <div className="chart-wrap"><Bar data={{

              labels: missingLabels,

              datasets: [{ label: "Missing values", data: missingValues, borderRadius: 6, backgroundColor: "#6685f5" }]

            }} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }} /></div>

          ) : <p className="muted">No missing-value details available.</p>}

        </div>

        <div className="report-card">

          <h4>Data quality overview</h4>

          <div className="quality-chart">

            <Doughnut data={{

              labels: ["Missing", "Duplicates", "Invalid emails"],

              datasets: [{ data: [missingTotal, Number(a.duplicate_rows || 0), Number(a.invalid_emails || 0)], backgroundColor: ["#f4a340", "#8b78e6", "#ed6b75"], borderWidth: 0 }]

            }} options={{ cutout: "70%", plugins: { legend: { position: "bottom" } } }} />

          </div>

        </div>

      </div>

      <div className="result-actions">

        <button className="secondary-btn" disabled={busy} onClick={onCompare}><Activity size={17} /> Compare quality</button>

        <button className="primary-btn" disabled={busy} onClick={onClean}><ArrowDownToLine size={17} /> Clean & download CSV</button>

      </div>

    </div>

  );

}



function CopyIcon(props) {

  return <FileSpreadsheet {...props} />;

}



function App() {

  const [user, setUser] = useState(null);

  const [checkingAuth, setCheckingAuth] = useState(true);

  const [page, setPage] = useState("Dashboard");

  const [mobileMenu, setMobileMenu] = useState(false);

  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  const [result, setResult] = useState(null);

  const [comparison, setComparison] = useState(null);

  const [history, setHistory] = useState([]);

  const [profile, setProfile] = useState({ name: "", email: "" });



  useEffect(() => {

    const token = localStorage.getItem("cleanslate_token");

    if (!token) { setCheckingAuth(false); return; }

    api.get("/auth/me")

      .then((res) => setUser(res.data.user || res.data))

      .catch(() => { localStorage.removeItem("cleanslate_token"); setUser(null); })

      .finally(() => setCheckingAuth(false));

  }, []);



  useEffect(() => {

    if (!user) return;

    loadHistory();

    loadProfile();

  }, [user]);



  async function loadHistory() {

    try {

      const res = await api.get("/history");

      setHistory(Array.isArray(res.data) ? res.data : res.data.history || []);

    } catch { setHistory([]); }

  }



  async function loadProfile() {

    try {

      const res = await api.get("/auth/profile");

      const p = res.data.user || res.data.profile || res.data;

      setProfile({ name: p.name || "", email: p.email || "" });

    } catch {

      setProfile({ name: user?.name || "", email: user?.email || "" });

    }

  }



  function authenticated(nextUser) {

    setUser(nextUser || { name: "", email: "" });

    setPage("Dashboard");

  }



  function logout() {

    localStorage.removeItem("cleanslate_token");

    setUser(null);

    setResult(null);

    setHistory([]);

    setPage("Dashboard");

  }



  async function analyzeFile(file) {

    setBusy(true); setError(""); setNotice(""); setComparison(null);

    const data = new FormData();

    data.append("file", file);

    try {

      const res = await api.post("/analyze", data);

      setResult(res.data);

      setPage("Dashboard");

      setNotice("Dataset analyzed successfully.");

      loadHistory();

    } catch (err) { setError(getError(err)); }

    finally { setBusy(false); }

  }



  async function compareFile() {

    if (!result?.filename) return;

    setBusy(true); setError(""); setNotice("");

    try {

      const file = window.__cleanslateLastFile;

      if (!file) {

        setError("Please upload the dataset again to compare its quality.");

        return;

      }

      const data = new FormData(); data.append("file", file);

      const res = await api.post("/compare", data);

      setComparison(res.data);

      setPage("Data Quality");

      setNotice("Before-and-after comparison is ready.");

      loadHistory();

    } catch (err) { setError(getError(err)); }

    finally { setBusy(false); }

  }



  async function cleanFile() {

    const file = window.__cleanslateLastFile;

    if (!file) {

      setError("Please upload the dataset again before cleaning.");

      return;

    }

    setBusy(true); setError(""); setNotice("");

    try {

      const data = new FormData(); data.append("file", file);

      const res = await api.post("/clean", data, { responseType: "blob" });

      const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8" }));

      const link = document.createElement("a");

      link.href = url; link.download = "cleanslate_cleaned.csv";

      document.body.appendChild(link); link.click(); link.remove();

      URL.revokeObjectURL(url);

      setNotice("Your cleaned CSV has been downloaded.");

    } catch (err) { setError(getError(err)); }

    finally { setBusy(false); }

  }



  async function saveProfile(event) {

    event.preventDefault(); setBusy(true); setError(""); setNotice("");

    try {

      const res = await api.put("/auth/profile", profile);

      setProfile(res.data.user || res.data.profile || profile);

      setNotice("Profile updated successfully.");

    } catch (err) { setError(getError(err)); }

    finally { setBusy(false); }

  }



  async function deleteHistory(id) {

    try {

      await api.delete(`/history/${id}`);

      loadHistory();

      setNotice("History item deleted.");

    } catch (err) { setError(getError(err)); }

  }



  async function clearHistory() {

    if (!window.confirm("Are you sure you want to delete all your history?")) return;

    try {

      await api.delete("/history");

      setHistory([]);

      setNotice("History cleared.");

    } catch (err) { setError(getError(err)); }

  }



  function navigate(nextPage) {

    setPage(nextPage);

    setMobileMenu(false);

    setError("");

    setNotice("");

  }



  const navItems = [

    { label: "Dashboard", icon: Home },

    { label: "Data Analysis", icon: BarChart3 },

    { label: "Data Quality", icon: ShieldCheck },

    { label: "History", icon: History },

    { label: "Profile", icon: User },

    { label: "About", icon: CircleHelp }

  ];



  const summary = result?.analysis || result?.before || {};

  const totalMissing = useMemo(() => Object.values(summary.missing_values || {}).reduce((s, n) => s + Number(n || 0), 0), [summary]);



  if (checkingAuth) return <div className="loading-screen"><LoaderCircle className="spin" size={30} /><span>Preparing your workspace...</span></div>;

  if (!user) return <AuthScreen onAuthenticated={authenticated} />;



  return (

    <div className="app-shell">

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>

        <div className="sidebar-brand">

          <span className="brand-mark"><Sparkles size={20} /></span>

          <span>CleanSlate</span>

          <button className="mobile-close" onClick={() => setMobileMenu(false)}><X size={20} /></button>

        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="side-nav">

          {navItems.map(({ label, icon: Icon }) => (

            <button key={label} className={page === label ? "nav-item active" : "nav-item"} onClick={() => navigate(label)}>

              <Icon size={18} /><span>{label}</span>{label === "History" && history.length > 0 && <small>{history.length}</small>}

            </button>

          ))}

        </nav>

        <div className="sidebar-bottom">

          <div className="help-card"><CircleHelp size={19} /><strong>Need help?</strong><span>Upload a dataset to get started with CleanSlate.</span></div>

          <button className="nav-item logout-btn" onClick={logout}><LogOut size={18} />Sign out</button>

          <div className="sidebar-user">

            <div className="avatar">{(user.name || user.email || "U").charAt(0).toUpperCase()}</div>

            <div><strong>{user.name || "CleanSlate User"}</strong><span>{user.email || ""}</span></div>

            <ChevronDown size={16} />

          </div>

        </div>

      </aside>



      {mobileMenu && <div className="sidebar-backdrop" onClick={() => setMobileMenu(false)} />}



      <main className="main-area">

        <header className="topbar">

          <button className="mobile-menu-btn" onClick={() => setMobileMenu(true)}><Menu size={21} /></button>

          <div className="breadcrumb">Workspace <span>/</span> <strong>{page}</strong></div>

          <div className="topbar-right">

            <span className="topbar-date"><span className="online-dot" /> Workspace active</span>

            <div className="avatar small-avatar">{(user.name || user.email || "U").charAt(0).toUpperCase()}</div>

          </div>

        </header>



        <div className="page-content">

          {error && <div className="alert alert-error page-alert"><AlertCircle size={17} />{error}<button onClick={() => setError("")}><X size={16} /></button></div>}

          {notice && <div className="alert alert-success page-alert"><CheckCircle2 size={17} />{notice}<button onClick={() => setNotice("")}><X size={16} /></button></div>}



          {page === "Dashboard" && <>

            <div className="welcome-row">

              <div><span className="eyebrow">OVERVIEW</span><h1>Good to see you, {user.name?.split(" ")[0] || "there"} 👋</h1><p>Here's your data workspace. Upload a dataset to get started.</p></div>

              <div className="date-chip"><Zap size={16} /> Intelligent data workspace</div>

            </div>

            <div className="dashboard-highlights">

              <StatCard icon={FileSpreadsheet} label="Rows analyzed" value={summary.total_rows ?? "—"} note="Latest dataset" />

              <StatCard icon={Database} label="Columns detected" value={summary.total_columns ?? "—"} note="Latest dataset" tone="purple" />

              <StatCard icon={AlertCircle} label="Missing values" value={summary.total_rows != null ? totalMissing : "—"} note="Latest dataset" tone="orange" />

              <StatCard icon={Clock3} label="Saved reports" value={history.length} note="In your history" tone="green" />

            </div>

            <UploadPanel onAnalyze={(file) => { window.__cleanslateLastFile = file; analyzeFile(file); }} busy={busy} />

            <ResultPanel result={result} onCompare={compareFile} onClean={cleanFile} busy={busy} />

          </>}



          {page === "Data Analysis" && <>

            <div className="page-heading"><span className="eyebrow">DATA INSIGHTS</span><h1>Data Analysis</h1><p>Review the structure and statistics of your uploaded dataset.</p></div>

            <UploadPanel onAnalyze={(file) => { window.__cleanslateLastFile = file; analyzeFile(file); }} busy={busy} />

            <ResultPanel result={result} onCompare={compareFile} onClean={cleanFile} busy={busy} />

          </>}



          {page === "Data Quality" && <>

            <div className="page-heading"><span className="eyebrow">VALIDATION & CLEANING</span><h1>Data Quality</h1><p>Identify missing values, duplicates and invalid records.</p></div>

            {comparison ? (

              <>

                <div className="stats-grid">

                  <StatCard icon={Database} label="Original rows" value={comparison.rows_before} />

                  <StatCard icon={CheckCircle2} label="Rows remaining" value={comparison.rows_remaining} tone="green" />

                  <StatCard icon={Trash2} label="Rows removed" value={comparison.rows_removed} tone="orange" />

                  <StatCard icon={ShieldCheck} label="Invalid emails before" value={comparison.before?.invalid_emails ?? "—"} tone="purple" />

                </div>

                <div className="report-card comparison-card">

                  <h3>Before and after cleaning</h3>

                  <div className="comparison-columns">

                    <div><span className="comparison-label">BEFORE</span><h2>{comparison.before?.total_rows ?? "—"} rows</h2><p>{comparison.before?.duplicate_rows ?? 0} duplicates · {comparison.before?.invalid_emails ?? 0} invalid emails</p></div>

                    <ArrowRight size={25} />

                    <div><span className="comparison-label">AFTER</span><h2>{comparison.after?.total_rows ?? comparison.rows_remaining} rows</h2><p>{comparison.after?.duplicate_rows ?? 0} duplicates · {comparison.after?.invalid_emails ?? 0} invalid emails</p></div>

                  </div>

                  <button className="primary-btn" onClick={cleanFile} disabled={busy}><ArrowDownToLine size={17} /> Download cleaned CSV</button>

                </div>

              </>

            ) : <div className="empty-state"><div className="empty-icon"><ShieldCheck size={28} /></div><h3>No quality comparison yet</h3><p>Analyze a dataset, then choose “Compare quality” to see the before-and-after report.</p><button className="primary-btn" onClick={() => navigate("Data Analysis")}>Go to Data Analysis</button></div>}

          </>}



          {page === "History" && <>

            <div className="page-heading heading-with-action"><div><span className="eyebrow">YOUR WORK</span><h1>Analysis History</h1><p>Review previous dataset analysis records.</p></div>{history.length > 0 && <button className="secondary-btn danger-outline" onClick={clearHistory}><Trash2 size={16} /> Clear history</button>}</div>

            <div className="table-card">

              {history.length ? <div className="table-scroll"><table><thead><tr><th>Dataset</th><th>Rows</th><th>Columns</th><th>Duplicates</th><th>Date</th><th></th></tr></thead><tbody>

                {history.map((item, index) => {

                  const stats = item.analysis || item.before || item;

                  return <tr key={item._id || item.id || index}>

                    <td><div className="file-cell"><span className="file-type"><FileSpreadsheet size={17} /></span><strong>{item.filename || item.fileName || "Dataset"}</strong></div></td>

                    <td>{stats.total_rows ?? item.rows ?? "—"}</td><td>{stats.total_columns ?? "—"}</td><td>{stats.duplicate_rows ?? "—"}</td>

                    <td>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—"}</td>

                    <td><button className="icon-btn danger-text" title="Delete record" onClick={() => deleteHistory(item._id || item.id)}><Trash2 size={16} /></button></td>

                  </tr>;

                })}

              </tbody></table></div> : <div className="empty-state"><div className="empty-icon"><History size={28} /></div><h3>Your history is empty</h3><p>When you analyze or compare datasets, your records will appear here.</p><button className="primary-btn" onClick={() => navigate("Dashboard")}>Analyze a dataset</button></div>}

            </div>

          </>}



          {page === "Profile" && <>

            <div className="page-heading"><span className="eyebrow">ACCOUNT SETTINGS</span><h1>Your Profile</h1><p>Manage your CleanSlate account details.</p></div>

            <div className="profile-card">

              <div className="profile-cover"><div className="profile-avatar">{(profile.name || user.name || "U").charAt(0).toUpperCase()}</div></div>

              <form className="profile-form" onSubmit={saveProfile}>

                <h3>Personal information</h3>

                <label>Full name<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required /></label>

                <label>Email address<input type="email" value={profile.email} disabled /></label>

                <div className="profile-actions"><button className="primary-btn" disabled={busy}>{busy ? "Saving..." : "Save changes"}</button></div>

              </form>

            </div>

          </>}



          {page === "About" && <>

            <div className="page-heading">

              <span className="eyebrow">GET TO KNOW US</span>

              <h1>About CleanSlate</h1>

              <p>Making data cleaning, validation and analytics simpler and smarter.</p>

            </div>

            <div className="report-card">

              <h3>Our Project</h3>

              <p>

                CleanSlate is an intelligent data cleaning, validation and analytics

                platform designed to make data processing easier, faster and more

                reliable. It helps users identify data quality issues, clean datasets

                and understand their data through meaningful insights.

              </p>

              <p><strong>Built with teamwork. Driven by innovation.</strong></p>

            </div>

            <div className="page-heading" style={{ marginTop: "28px" }}>

              <span className="eyebrow">THE PEOPLE BEHIND THE PROJECT</span>

              <h2>Project Owners &amp; Development Team</h2>

              <p>A collaborative project developed with dedication and teamwork.</p>

            </div>

            <div className="stats-grid">

              {["Achint", "Reshma Rawat", "Chandan Yadav", "Nomaan Khan"].map((member) => (

                <div className="stat-card" key={member}>

                  <div className="stat-icon blue"><User size={20} /></div>

                  <div className="stat-label">PROJECT OWNER</div>

                  <div className="stat-value">{member}</div>

                </div>

              ))}

            </div>

          </>}

          <footer className="page-footer">© 2026 CleanSlate · Intelligent Data Cleaning & Analytics</footer>

        </div>

      </main>

    </div>

  );

}



export default App;
