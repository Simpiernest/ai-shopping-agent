import { Suspense } from "react";
import { ChatSkeleton, ChatView } from "@/components/app/chat/chat-view";

export default function ConversationPage({ params, searchParams }: PageProps<"/chat/[conversationId]">) {
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <Conversation params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Conversation({ params, searchParams }: PageProps<"/chat/[conversationId]">) {
  const [{ conversationId }, { listing }] = await Promise.all([params, searchParams]);
  // `key` resets local chat state when switching conversations.
  return <ChatView key={conversationId} conversationId={conversationId} returnListingId={typeof listing === "string" ? listing : undefined} />;
}
