// File: `src/components/CommentForm.jsx`
import {useState} from "react";
import {useAuth} from "../context/useAuth";
import {API_BASE_URL} from "../config/api.js";

export default function CommentForm({postId, parentId = null, onAdd, onReplace}) {
    const {token, userId} = useAuth();
    const [text, setText] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        if (!text.trim() || !token) return;
        setSubmitting(true);

        // optimistic local object with temp id, user info and optional parentId
        const tempId = `temp-${Date.now()}`;
        const optimistic = {
            id: tempId,
            text: text.trim(),
            content: text.trim(), // backend may use `content`
            createdAt: new Date().toISOString(),
            user: {id: userId, displayName: "You"},
            parentId: parentId ?? null,
        };
        onAdd(optimistic);
        setText("");

        try {
            const res = await fetch(`${API_BASE_URL}/posts/${postId}/comments`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({text: optimistic.text, parentId: optimistic.parentId}),
            });
            if (!res.ok) throw new Error("Failed to post comment");
            const saved = await res.json();
            // replace optimistic with saved if callback provided
            if (typeof onReplace === "function") {
                onReplace(tempId, saved);
            } else {
                // fallback: add saved (may duplicate)
                onAdd(saved);
            }
        } catch (err) {
            console.error(err);
            // optionally remove optimistic comment here if desired
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form className="comment-form" onSubmit={submit}>
            <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={parentId ? "Skriv ett svar..." : "Skriv en kommentar..."}
                rows={2}
                disabled={submitting}
            />
            <button type="submit" disabled={submitting || !text.trim()}>
                {parentId ? "Svara" : "Spara"}
            </button>
        </form>
    );
}
