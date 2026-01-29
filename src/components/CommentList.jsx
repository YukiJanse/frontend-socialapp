import {useEffect, useState} from "react";
import {useAuth} from "../context/useAuth";
import CommentForm from "./CommentForm.jsx";
import {API_BASE_URL} from "../config/api.js";
import "./Comment.css";

export default function CommentList({postId, initialCount = null}) {
    const {token} = useAuth();
    const [comments, setComments] = useState([]);
    const [loading, setLoading] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [count, setCount] = useState(
        typeof initialCount === "number" ? initialCount : null
    );

    useEffect(() => {
        setCount(typeof initialCount === "number" ? initialCount : null);
    }, [initialCount]);

    useEffect(() => {
        setComments([]);
        setLoaded(false);
        setExpanded(false);
        setLoading(false);
    }, [postId]);

    // fetch & normalize server responses (array or common wrappers)
    const fetchComments = async (page = 0, size = 100) => {
        if (!postId || !token) return;
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/posts/${postId}/comments?page=${page}&size=${size}`, {
                headers: {Authorization: `Bearer ${token}`},
            });
            if (!res.ok) throw new Error(`Failed to load comments (${res.status})`);
            const data = await res.json();

            // normalize: accept direct array, or wrappers like {comments: []}, {content: []}, {items: []}
            let items = [];
            if (Array.isArray(data)) {
                items = data;
            } else if (data && typeof data === "object") {
                if (Array.isArray(data.comments)) items = data.comments;
                else if (Array.isArray(data.content)) items = data.content;
                else if (Array.isArray(data.items)) items = data.items;
                else if (Array.isArray(data.data)) items = data.data;
                else {
                    // maybe the API returned a single comment object
                    items = data.comment ? [data.comment] : [];
                }

                // if server returns a total count field, use it when we don't have initialCount
                if (count === null && typeof data.commentCount === "number") {
                    setCount(data.commentCount);
                }
            }

            setComments(items);
            setLoaded(true);
            if (count === null) setCount(Array.isArray(items) ? items.length : 0);
            console.log("API comments:", items);
        } catch (e) {
            console.error("fetchComments error:", e);
            setComments([]);
            if (count === null) setCount(0);
            setLoaded(true);
        } finally {
            setLoading(false);
        }
    };

    // ensure we try fetching when expanded and token becomes available
    useEffect(() => {
        if (expanded && !loaded && token) {
            fetchComments();
        }
    }, [expanded, token, loaded, postId]);

    const toggleExpanded = () => {
        const willExpand = !expanded;
        setExpanded(willExpand);
        // optimistic immediate fetch if token is present
        if (willExpand && !loaded && token) fetchComments();
    };

    const handleAdd = async () => {
        await fetchComments(0, 100);
        setLoaded(true);
        setExpanded(true);
        setCount((c) => (typeof c === "number" ? c + 1 : 1));
    };

    const handleReplace = (tempId, saved) => {
        setComments((s) => {
            if (!Array.isArray(s)) return [saved];
            const found = s.findIndex((c) => String(c?.id) === String(tempId));
            if (found >= 0) {
                const next = [...s];
                next[found] = saved;
                return next;
            }
            return [saved, ...s];
        });
        setCount((c) => (typeof c === "number" ? c : (Array.isArray(comments) ? comments.length + 1 : 1)));
    };

    if (!postId) return null;

    return (
        <div className="comments-wrapper">
            {!expanded ? (
                <button
                    type="button"
                    className="comments-toggle"
                    onClick={toggleExpanded}
                    aria-expanded="false"
                >
                    {loading
                        ? "Loading..."
                        : count !== null
                            ? `${count} comment${count === 1 ? "" : "s"}`
                            : "View comments"}
                </button>
            ) : (
                <div className="comments-expanded">
                    <button
                        type="button"
                        className="comments-toggle"
                        onClick={toggleExpanded}
                        aria-expanded="true"
                    >
                        Hide comments
                    </button>

                    <CommentForm postId={postId} onAdd={handleAdd} onReplace={handleReplace}/>

                    {loading ? (
                        <div className="comments-loading">Laddar kommentarer...</div>
                    ) : comments.length === 0 ? (
                        <div className="no-comments">Inga kommentarer ännu</div>
                    ) : (
                        <ul className="comment-list">
                            {(() => {
                                const list = Array.isArray(comments) ? comments.slice() : [];

                                // build id -> node map and ensure each node has a replies array
                                const nodeMap = new Map();
                                list.forEach((c, idx) => {
                                    const key = String(c?.id ?? `temp-${idx}`);
                                    nodeMap.set(key, {
                                        ...c,
                                        replies: Array.isArray(c.replies) ? c.replies.slice() : []
                                    });
                                });

                                // attach children to parents
                                const roots = [];
                                list.forEach((c, idx) => {
                                    const key = String(c?.id ?? `temp-${idx}`);
                                    const node = nodeMap.get(key);
                                    const parentId = c?.parentId ?? c?.parent?.id ?? null;
                                    if (parentId != null && nodeMap.has(String(parentId))) {
                                        nodeMap.get(String(parentId)).replies.push(node);
                                    } else {
                                        roots.push(node);
                                    }
                                });

                                // fallback: if every comment had a parent (roots empty) render all nodes as top-level
                                const topLevel = roots.length > 0 ? roots : Array.from(nodeMap.values());

                                const renderNode = (n, idx) => {
                                    const content = n?.content ?? n?.text ?? "";
                                    const authorName =
                                        n?.user?.displayName ??
                                        n?.user?.name ??
                                        n?.user?.username ??
                                        n?.authorDisplayName ??
                                        n?.displayName ??
                                        "Unknown";
                                    const created = n?.createdAt ? new Date(n.createdAt).toLocaleString() : "—";
                                    return (
                                        <li key={n?.id ?? `temp-${idx}`}
                                            className={n?.parentId ? "comment-reply" : "comment-item"}>
                                            <div className="comment-meta">
                                                <strong>{authorName}</strong>
                                                <span className="comment-date">{created}</span>
                                            </div>
                                            <div className="comment-text">{content}</div>

                                            <div className="comment-actions">
                                                <details className="reply-toggle">
                                                    <summary>Reply</summary>
                                                    <div className="reply-form">
                                                        <CommentForm
                                                            postId={postId}
                                                            parentId={n?.id}
                                                            onAdd={handleAdd}
                                                            onReplace={handleReplace}
                                                        />
                                                    </div>
                                                </details>
                                            </div>

                                            {Array.isArray(n.replies) && n.replies.length > 0 && (
                                                <ul className="reply-list">
                                                    {n.replies.map((child, j) => renderNode(child, j))}
                                                </ul>
                                            )}
                                        </li>
                                    );
                                };

                                return topLevel.map((node, i) => renderNode(node, i));
                            })()}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}