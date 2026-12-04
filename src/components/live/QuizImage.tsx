"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { mediaUrl } from "@/lib/liveQuizMediaPath";

/**
 * A teacher's uploaded picture (075). Renders nothing for anything that is not one of our
 * picture names, and quietly disappears if the file was deleted (the game still works).
 */
export function QuizImage({
  path,
  alt = "",
  className,
  eager = false,
}: {
  path: string | null | undefined;
  alt?: string;
  className?: string;
  eager?: boolean;
}) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  const url = mediaUrl(path);
  if (!url || failedPath === path) return null;
  return (
    <img
      src={url}
      alt={alt}
      className={className}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailedPath(path ?? null)}
    />
  );
}

/** The question's picture: the uploaded one when there is one, otherwise the emoji. */
export function QuestionPicture({
  question,
  className,
  imageClassName,
  eager = false,
}: {
  question: { pic?: string; img?: string };
  className: string;
  imageClassName?: string;
  eager?: boolean;
}) {
  if (mediaUrl(question.img)) return <QuizImage path={question.img} className={imageClassName ?? className} eager={eager} />;
  if (question.pic) return <span className={className} aria-hidden="true">{question.pic}</span>;
  return null;
}
