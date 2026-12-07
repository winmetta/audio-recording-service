import ReactMarkdown, { type Components } from "react-markdown";

/**
 * Styles for each element, because the page's reset removes list markers and
 * heading sizes. Headings become small bold lines under the section's own
 * heading, whatever level was written.
 */
const components: Components = {
  h1: (props) => <h4 className="font-bold" {...props} />,
  h2: (props) => <h4 className="font-bold" {...props} />,
  h3: (props) => <h4 className="font-semibold" {...props} />,
  h4: (props) => <h4 className="font-semibold" {...props} />,
  h5: (props) => <h4 className="font-semibold" {...props} />,
  h6: (props) => <h4 className="font-semibold" {...props} />,
  ul: (props) => <ul className="list-disc space-y-1 ps-6" {...props} />,
  ol: (props) => <ol className="list-decimal space-y-1 ps-6" {...props} />,
  blockquote: (props) => (
    <blockquote className="border-s-4 border-stone ps-4" {...props} />
  ),
  a: (props) => (
    <a
      className="font-semibold text-brand underline hover:text-brand-strong"
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    />
  ),
  // Images are not part of an agreement, and would load from anywhere.
  img: () => null,
};

/**
 * Renders Markdown as HTML. The text is turned into elements, never inserted
 * as HTML: raw HTML in it is shown as plain text, and a link with an unsafe
 * address (such as `javascript:`) loses its address.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-2">
      <ReactMarkdown components={components}>{children}</ReactMarkdown>
    </div>
  );
}
