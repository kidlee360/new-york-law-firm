"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";

export type ErrorPageProps = { error: Error & { digest?: string }; retry: () => void };

export function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => console.error(error), [error]);
  return (
    <MessagePage
      title="Something went wrong"
      actions={
        <>
          <Button onClick={() => retry()}>Try again</Button>
          <Button asChild variant="outline"><Link href="/home" prefetch={false}>Go to my home page</Link></Button>
        </>
      }
    >
      <p>This page couldn&apos;t be loaded. Anything you had already saved is safe.</p>
      {error.digest && <p className="text-xs">If it keeps happening, quote this code: {error.digest}</p>}
    </MessagePage>
  );
}
