"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Brain, AlertTriangle } from "lucide-react";
import Link from "next/link";

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("Invalid email or password.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <main
      className="flex min-h-screen items-center justify-center px-4"
      style={{ background: "#0d0818" }}
    >
      {/* Soft glow behind form */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background: "radial-gradient(ellipse 70% 50% at 50% 30%, rgba(109,40,217,0.10) 0%, transparent 70%)",
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-sm"
      >
        {/* Logo */}
        <div className="mb-8 text-center">
          <div
            className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              boxShadow: "0 4px 24px rgba(109,40,217,0.4)",
            }}
          >
            <Brain size={26} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">AitneMed.AI</h1>
          <p className="mt-1.5 text-sm text-purple-300">Compassionate dementia care companion</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl p-6"
          style={{
            background: "rgba(88,28,135,0.18)",
            border: "1px solid rgba(139,92,246,0.2)",
          }}
        >
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-purple-300">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl px-3 py-3 text-sm text-white placeholder-purple-500 outline-none transition"
              style={{
                background: "rgba(88,28,135,0.3)",
                border: "1px solid rgba(139,92,246,0.25)",
              }}
              onFocus={(e) => (e.target.style.borderColor = "rgba(139,92,246,0.7)")}
              onBlur={(e) => (e.target.style.borderColor = "rgba(139,92,246,0.25)")}
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-purple-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl px-3 py-3 text-sm text-white placeholder-purple-500 outline-none transition"
              style={{
                background: "rgba(88,28,135,0.3)",
                border: "1px solid rgba(139,92,246,0.25)",
              }}
              onFocus={(e) => (e.target.style.borderColor = "rgba(139,92,246,0.7)")}
              onBlur={(e) => (e.target.style.borderColor = "rgba(139,92,246,0.25)")}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-800/60 bg-red-950/40 px-3 py-2.5 text-sm text-red-300">
              <AlertTriangle size={14} className="shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl py-3 text-sm font-bold text-white transition disabled:opacity-50"
            style={{
              background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
              boxShadow: loading ? "none" : "0 4px 20px rgba(109,40,217,0.35)",
            }}
          >
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-purple-500">
          No account?{" "}
          <Link href="/signup" className="text-violet-400 hover:text-violet-300 font-semibold">
            Create one
          </Link>
        </p>
      </motion.div>
    </main>
  );
}
