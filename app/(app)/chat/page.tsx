import type { Metadata } from "next";
import { ChatView } from "@/components/app/chat/chat-view";

export const metadata: Metadata = { title: "New chat — Simpi" };

export default function NewChatPage() {
  return <ChatView />;
}
