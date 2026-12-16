import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Markdown limpio (negritas, listas, checklists, citas, enlaces). No admite HTML crudo. */
export function RichText({ children }: { children: string }) {
  return (
    <div className="rich-text">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node, ...props }) => {
            void node;
            return <a {...props} target="_blank" rel="noopener noreferrer nofollow" />;
          },
          input: ({ node, ...props }) => {
            void node;
            return <input {...props} disabled />;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
