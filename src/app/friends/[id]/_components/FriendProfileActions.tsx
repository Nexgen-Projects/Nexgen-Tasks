"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import ConfirmModal from "@/components/ConfirmModal";
import { FRIENDS_UPDATED_EVENT } from "@/lib/friends";

export default function FriendProfileActions({
  friendshipId,
  friendName,
}: {
  friendshipId: string;
  friendName: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleUnfriend() {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/friends/${friendshipId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        toast.error("Não foi possível desfazer a amizade.");
        setIsSubmitting(false);
        return;
      }

      toast.success(`Você e ${friendName} não são mais amigos.`);
      window.dispatchEvent(new CustomEvent(FRIENDS_UPDATED_EVENT));
      router.push("/friends");
      router.refresh();
    } catch {
      toast.error("Não foi possível desfazer a amizade.");
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />

      <button
        type="button"
        onClick={() => setConfirming(true)}
        disabled={isSubmitting}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[var(--buttonRed)] px-4 py-2 text-sm font-bold text-[var(--buttonRedText)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
      >
        <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
        Desfazer amizade
      </button>

      {confirming && (
        <ConfirmModal
          message={`Tem certeza que deseja desfazer a amizade com ${friendName}?`}
          onConfirm={() => void handleUnfriend()}
          onCancel={() => {
            if (!isSubmitting) setConfirming(false);
          }}
          loading={isSubmitting}
        />
      )}
    </>
  );
}
