import React, { useEffect, useMemo, useState } from "react";
import { api, setToken } from "./api.js";

const covers = [
  "photo-1470252649378-9c29740c9fa8",
  "photo-1490730141103-6cac27aaab94",
  "photo-1441974231531-c6227db76b6e",
  "photo-1519681393784-d120267933ba",
];

function readUser() {
  try {
    return JSON.parse(localStorage.getItem("margin-user") || "null");
  } catch {
    return null;
  }
}

function postList(payload) {
  const rows = Array.isArray(payload) ? payload : payload?.posts || payload?.items;
  if (!Array.isArray(rows)) throw new Error("The posts API returned an unexpected response.");
  return rows.filter(post => post && post.id != null && post.published !== false && post.isPublished !== false);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" }).format(date);
}

function authorName(post) {
  return post.author?.name || post.user?.name || "Margin contributor";
}

function coverFor(post, index = 0) {
  return post.coverImage || post.image || `https://images.unsplash.com/${covers[index % covers.length]}?auto=format&fit=crop&w=1200&q=85`;
}

function Icon({ name }) {
  if (name === "search") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>;
  }
  if (name === "arrow") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>;
  }
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7" /></svg>;
}

function App() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [category, setCategory] = useState("All stories");
  const [search, setSearch] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dialog, setDialog] = useState("");
  const [authMode, setAuthMode] = useState("login");
  const [user, setUser] = useState(readUser);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadPosts() {
    setLoading(true);
    setPageError("");
    try {
      setPosts(postList(await api.listPosts()));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts();
  }, []);

  const categories = useMemo(
    () => ["All stories", ...new Set(posts.map(post => post.category || post.tag).filter(Boolean))],
    [posts],
  );
  const visiblePosts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return posts.filter(post => {
      const postCategory = post.category || post.tag || "Field notes";
      const searchable = `${post.title || ""} ${post.excerpt || ""} ${post.content || ""} ${authorName(post)}`.toLowerCase();
      return (category === "All stories" || postCategory === category) && (!query || searchable.includes(query));
    });
  }, [posts, category, search]);
  const featured = visiblePosts[0];

  async function openPost(post) {
    setSelectedPost(post);
    setDetailLoading(true);
    setActionError("");
    try {
      const result = await api.getPost(post.id);
      setSelectedPost(result?.post || result);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDialog() {
    setDialog("");
    setActionError("");
  }

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true);
    setActionError("");
    const form = new FormData(event.currentTarget);
    const details = Object.fromEntries(form.entries());
    try {
      const result = authMode === "register"
        ? await api.register(details)
        : await api.login(details);
      const token = result?.accessToken || result?.token;
      if (!token) throw new Error("The API response did not include an authentication token.");
      const nextUser = result.user || { name: details.name || details.email, email: details.email };
      setToken(token);
      localStorage.setItem("margin-user", JSON.stringify(nextUser));
      setUser(nextUser);
      closeDialog();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    setToken(null);
    localStorage.removeItem("margin-user");
    setUser(null);
  }

  async function submitPost(event) {
    event.preventDefault();
    setBusy(true);
    setActionError("");
    const form = new FormData(event.currentTarget);
    const details = Object.fromEntries(form.entries());
    details.published = form.get("published") === "on";
    const editing = dialog === "edit";
    const postId = editing ? selectedPost.id : null;
    try {
      const result = editing
        ? await api.updatePost(postId, details)
        : await api.createPost(details);
      const created = result?.post || result;
      closeDialog();
      await loadPosts();
      if (editing) {
        const updated = await api.getPost(postId);
        setSelectedPost(updated?.post || updated);
      } else if (created?.id && created.published) {
        setSelectedPost(created);
      }
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const content = new FormData(form).get("content")?.toString().trim();
    if (!content || !selectedPost) return;
    setBusy(true);
    setActionError("");
    try {
      await api.createComment(selectedPost.id, content);
      const result = await api.getPost(selectedPost.id);
      setSelectedPost(result?.post || result);
      form.reset();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(commentId) {
    setBusy(true);
    setActionError("");
    try {
      await api.deleteComment(commentId);
      const result = await api.getPost(selectedPost.id);
      setSelectedPost(result?.post || result);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function removePost() {
    if (!window.confirm("Delete this post? This cannot be undone.")) return;
    setBusy(true);
    setActionError("");
    try {
      await api.deletePost(selectedPost.id);
      setSelectedPost(null);
      await loadPosts();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const ownsPost = selectedPost && user?.id != null &&
    String(selectedPost.authorId || selectedPost.author?.id || selectedPost.userId) === String(user.id);

  return (
    <div className="app-shell">
      <div className="topline">A journal for the curious, the thoughtful, and the still becoming.</div>
      <header className="site-header">
        <a className="wordmark" href="#" onClick={event => { event.preventDefault(); setSelectedPost(null); }}>margin<span>.</span></a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#stories" onClick={() => setSelectedPost(null)}>Stories</a>
          <a href="#about">About</a>
        </nav>
        <div className="header-actions">
          <button className="icon-button search-trigger" aria-label="Search stories" onClick={() => document.querySelector("#story-search")?.focus()}>
            <Icon name="search" />
          </button>
          {user ? (
            <>
              <button className="write-button" onClick={() => { setActionError(""); setDialog("write"); }}>Write a story <span>+</span></button>
              <button className="account-button" onClick={logout} title="Sign out">{user.name || user.email || "Sign out"} <span className="logout-label">· Sign out</span></button>
            </>
          ) : (
            <>
              <button className="login-button" onClick={() => { setAuthMode("login"); setActionError(""); setDialog("auth"); }}>Log in</button>
              <button className="write-button" onClick={() => { setAuthMode("register"); setActionError(""); setDialog("auth"); }}>Join Margin <span>↗</span></button>
            </>
          )}
        </div>
      </header>

      {selectedPost ? (
        <main className="article-page">
          <button className="back-link" onClick={() => { setSelectedPost(null); setActionError(""); }}>← All stories</button>
          {detailLoading ? <div className="loading-state">Opening story…</div> : (
            <>
              <article className="article">
                <p className="eyebrow">{selectedPost.category || selectedPost.tag || "Field notes"} <span>·</span> {formatDate(selectedPost.createdAt || selectedPost.created_at)}</p>
                <h1>{selectedPost.title}</h1>
                <p className="article-byline">Words by <strong>{authorName(selectedPost)}</strong></p>
                {(selectedPost.coverImage || selectedPost.image) && <img className="article-cover" src={coverFor(selectedPost)} alt="" />}
                <div className="article-copy">{selectedPost.content || selectedPost.body || selectedPost.excerpt || "This story has no body yet."}</div>
              </article>
              {ownsPost && <div className="article-owner-actions"><button className="edit-button" disabled={busy} onClick={() => { setActionError(""); setDialog("edit"); }}>Edit story</button><button className="danger-button" disabled={busy} onClick={removePost}>Delete story</button></div>}
              <section className="comments-section">
                <div className="comments-heading"><div><p className="eyebrow">The conversation</p><h2>Reader notes <span>{selectedPost.comments?.length || 0}</span></h2></div></div>
                {user ? (
                  <form className="comment-form" onSubmit={submitComment}>
                    <label className="sr-only" htmlFor="comment-content">Add a comment</label>
                    <textarea id="comment-content" name="content" placeholder="Add a thoughtful note…" required maxLength={2000} />
                    <button className="dark-button" disabled={busy}>Post comment <Icon name="arrow" /></button>
                  </form>
                ) : <p className="sign-in-note"><button onClick={() => { setAuthMode("login"); setDialog("auth"); }}>Log in</button> to join the conversation.</p>}
                {selectedPost.comments?.length ? (
                  <div className="comment-list">
                    {selectedPost.comments.map((comment, index) => {
                      const commentOwner = user?.id != null && String(comment.userId || comment.authorId || comment.author?.id) === String(user.id);
                      return (
                        <article className="comment" key={comment.id || index}>
                          <div className="comment-avatar">{(comment.author?.name || comment.user?.name || "R").charAt(0).toUpperCase()}</div>
                          <div className="comment-content">
                            <div className="comment-meta"><strong>{comment.author?.name || comment.user?.name || "Reader"}</strong><time>{formatDate(comment.createdAt || comment.created_at)}</time></div>
                            <p>{comment.content || comment.body}</p>
                            {commentOwner && <button className="text-danger" disabled={busy} onClick={() => removeComment(comment.id)}>Delete</button>}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : <p className="empty-comments">No notes yet. Start the conversation.</p>}
              </section>
            </>
          )}
        </main>
      ) : (
        <main>
          <section className="intro">
            <div className="intro-copy">
              <p className="eyebrow"><span className="eyebrow-mark"></span> Ideas worth sitting with</p>
              <h1>Stories for a<br /><em>more thoughtful</em> life.</h1>
              <p className="intro-description">An independent journal about the things that shape us — culture, creativity, and finding meaning in the everyday.</p>
              <a className="intro-link" href="#stories">Explore the journal <Icon name="arrow" /></a>
            </div>
            <div className="intro-art">
              <img className="hero-photo" src="https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1400&q=85" alt="Soft morning light over a misty countryside" />
              <span className="art-caption">VOL. 01 — NOTES ON BEGINNING</span>
            </div>
            <div className="intro-side-note">A LITTLE SPACE<br />TO THINK CLEARLY.</div>
          </section>

          <section className="featured-wrap" aria-label="Featured story">
            <div className="featured-label"><span>01</span> THE LATEST</div>
            {featured ? (
              <button className="featured-story" onClick={() => openPost(featured)}>
                <span className="featured-image" style={{ backgroundImage: `url("${coverFor(featured, 0)}")` }}></span>
                <span className="featured-info">
                  <span className="eyebrow">{featured.category || featured.tag || "Field notes"} <span>·</span> {formatDate(featured.createdAt || featured.created_at)}</span>
                  <span className="featured-title">{featured.title}</span>
                  <span className="featured-excerpt">{featured.excerpt || featured.content || "A new perspective, waiting to be discovered."}</span>
                  <span className="featured-meta">By {authorName(featured)} <span className="round-arrow"><Icon name="arrow" /></span></span>
                </span>
              </button>
            ) : loading ? <div className="featured-empty">Gathering the latest stories…</div> : null}
          </section>

          <section className="stories-section" id="stories">
            <div className="section-top">
              <div><p className="eyebrow">Read, reflect, return</p><h2>The journal<span>.</span></h2></div>
              <label className="search-field"><Icon name="search" /><input id="story-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a story" /></label>
            </div>
            <div className="story-toolbar">
              <div className="category-list" aria-label="Filter by category">
                {categories.map(item => <button key={item} className={category === item ? "category-chip active" : "category-chip"} onClick={() => setCategory(item)}>{item}</button>)}
              </div>
              <span className="story-count">{visiblePosts.length} {visiblePosts.length === 1 ? "story" : "stories"}</span>
            </div>
            {pageError && <div className="error-banner" role="alert"><span>We couldn’t load the journal: {pageError}</span><button onClick={loadPosts}>Try again</button></div>}
            {loading ? <div className="loading-state">Gathering the stories…</div> : visiblePosts.length ? (
              <div className="story-grid">
                {visiblePosts.map((post, index) => (
                  <button className="story-card" key={post.id} onClick={() => openPost(post)}>
                    <span className="story-image-wrap"><img src={coverFor(post, index + 1)} alt="" loading="lazy" /><span className="story-image-arrow"><Icon name="arrow" /></span></span>
                    <span className="story-card-copy">
                      <span className="story-card-meta">{post.category || post.tag || "Field notes"} <span>·</span> {formatDate(post.createdAt || post.created_at)}</span>
                      <span className="story-card-title">{post.title}</span>
                      <span className="story-card-excerpt">{post.excerpt || post.content || "A story to pause with."}</span>
                      <span className="story-author">{authorName(post)}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : !pageError ? <div className="empty-state"><span className="empty-mark">m.</span><h3>No stories just yet.</h3><p>Check back soon — something thoughtful is on its way.</p></div> : null}
          </section>

          <section className="about-strip" id="about">
            <p className="eyebrow">A note on Margin</p>
            <p>Not everything needs an answer. Some things just need <em>a little more room.</em></p>
            <span>Independent writing, made with care.</span>
          </section>
        </main>
      )}

      <footer className="site-footer"><a className="wordmark" href="#" onClick={event => { event.preventDefault(); setSelectedPost(null); }}>margin<span>.</span></a><span>Make room for a different point of view.</span><span>© {new Date().getFullYear()} Margin Journal · Created by KUMAR SHUBHAM</span></footer>

      {actionError && selectedPost && <div className="inline-error" role="alert">{actionError}<button onClick={() => setActionError("")} aria-label="Dismiss error">×</button></div>}
      {dialog && (
        <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" onClick={closeDialog} aria-label="Close dialog">×</button>
            <p className="eyebrow">{dialog === "auth" ? "Welcome to Margin" : "Your words belong here"}</p>
            <h2 id="modal-title">{dialog === "write" ? "Write a story." : dialog === "edit" ? "Edit your story." : authMode === "login" ? "Good to have you back." : "Make room for more."}</h2>
            {dialog === "auth" ? (
              <form className="modal-form" onSubmit={submitAuth}>
                {authMode === "register" && <label>Your name<input name="name" autoComplete="name" defaultValue="Kumar Shubham" required /></label>}
                <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
                <label>Password<input name="password" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={8} required /></label>
                {actionError && <p className="form-error" role="alert">{actionError}</p>}
                <button className="dark-button modal-submit" disabled={busy}>{busy ? "One moment…" : authMode === "login" ? "Log in" : "Create account"} <Icon name="arrow" /></button>
                <p className="modal-switch">{authMode === "login" ? "New around here?" : "Already have an account?"} <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setActionError(""); }}>{authMode === "login" ? "Join Margin" : "Log in"}</button></p>
              </form>
            ) : (
              <form className="modal-form" onSubmit={submitPost}>
                <label>Story title<input name="title" maxLength={180} defaultValue={dialog === "edit" ? selectedPost?.title : ""} required /></label>
                <label>Short introduction<textarea name="excerpt" rows="2" maxLength={320} placeholder="What should readers know before they begin?" defaultValue={dialog === "edit" ? selectedPost?.excerpt : ""} /></label>
                <label>Your story<textarea name="content" rows="8" defaultValue={dialog === "edit" ? selectedPost?.content || selectedPost?.body : ""} required /></label>
                <label>Topic<input name="category" placeholder="Culture, creativity, life…" defaultValue={dialog === "edit" ? selectedPost?.category || selectedPost?.tag : ""} /></label>
                <label className="check-label"><input type="checkbox" name="published" defaultChecked={dialog === "edit" ? selectedPost?.published !== false : true} /> Publish this story</label>
                {actionError && <p className="form-error" role="alert">{actionError}</p>}
                <button className="dark-button modal-submit" disabled={busy}>{busy ? "Saving…" : dialog === "edit" ? "Save changes" : "Publish story"} <Icon name="arrow" /></button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
