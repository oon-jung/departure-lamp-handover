const sentences = new Intl.Segmenter('ko', { granularity: 'sentence' });

export function splitReply(content: string): string[] {
  return Array.from(sentences.segment(content), (part) => part.segment.trim()).filter(Boolean);
}

export function AssistantReply({ content }: { content: string }) {
  return (
    <div className="flex flex-col items-start gap-2">
      {splitReply(content).map((sentence, index) => (
        <p
          key={index}
          className="max-w-[36rem] break-words rounded-xl rounded-tl-sm border border-line px-4 py-3 text-[15px] leading-7"
        >
          {sentence}
        </p>
      ))}
    </div>
  );
}
