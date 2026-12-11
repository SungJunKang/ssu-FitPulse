import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  content: string;
}

function normalizeBrTags(raw: string): string {
  return raw
    .split('\n')
    .map((line) => {
      if (line.trim().startsWith('|')) {
        return line.replace(/<br\s*\/?>/gi, ' · ');
      }
      return line.replace(/<br\s*\/?>/gi, '  \n');
    })
    .join('\n');
}

export function CoachMarkdown({ content }: Props) {
  const cleaned = normalizeBrTags(content);

  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h3 className="font-extrabold text-sm sm:text-base mt-3 mb-1.5 text-slate-900 dark:text-white">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3 className="font-extrabold text-sm sm:text-base mt-3 mb-1.5 text-slate-900 dark:text-white">
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4 className="font-bold text-xs sm:text-sm mt-2.5 mb-1 text-indigo-600 dark:text-indigo-400">
              {children}
            </h4>
          ),
          h4: ({ children }) => (
            <h4 className="font-bold text-xs sm:text-sm mt-2.5 mb-1 text-indigo-600 dark:text-indigo-400">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="my-1">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-bold text-slate-900 dark:text-white">{children}</strong>
          ),
          ul: ({ children }) => <ul className="list-disc pl-5 my-1.5 space-y-1">{children}</ul>,
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 my-1.5 space-y-1">{children}</ol>
          ),
          hr: () => <hr className="my-3 border-slate-200 dark:border-slate-700" />,
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 pl-3 pr-2.5 py-2 border-l-4 border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 rounded-r-xl text-slate-700 dark:text-slate-200">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-[11px] font-mono">
              {children}
            </code>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-xs border-collapse leading-relaxed">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-200/70 dark:bg-slate-700/80">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 font-bold text-left text-slate-700 dark:text-slate-200 border-b border-slate-300 dark:border-slate-600 whitespace-nowrap">
              {children}
            </th>
          ),
          tr: ({ children }) => (
            <tr className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900/50 dark:even:bg-slate-800/50">
              {children}
            </tr>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 align-top border-b border-slate-200/70 dark:border-slate-700/70 text-slate-700 dark:text-slate-200">
              {children}
            </td>
          ),
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
