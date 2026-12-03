"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  Strikethrough,
  Underline as UnderlineIcon,
} from "lucide-react";
import React, { useEffect, useRef } from "react";
import { Button } from "@usesend/ui/src/button";
import { TextMenu } from "./menus/TextMenu";
import { cn } from "@usesend/ui/lib/utils";

import { extensions } from "./extensions";
import LinkMenu from "./menus/LinkMenu";
import { Content, Editor as TipTapEditor } from "@tiptap/core";
import { UploadFn } from "./extensions/ImageExtension";

const content = `<h2>Hello World!</h2>

<h3>useSend is the best open source resend alternative.</h3>

<p>Use markdown (<code># </code>, <code>## </code>, <code>### </code>, <code>\`\`</code>, <code>* *</code>, <code>** **</code>) to write your email. </p>
<p>You can <b>Bold</b> text.
You can <i>Italic</i> text.
You can <u>Underline</u> text.
You can <del>Delete</del> text.
You can <code>Code</code> text.
you can change <span style="color: #dc2626;"> color</span> of text. Add <a href="https://usesend.com" target="_blank">link</a> to text
</p>
<br>
You can create ordered list
<ol>
  <li>Ordered list item</li>
  <li>Ordered list item</li>
  <li>Ordered list item</li>
</ol>

<br>
You can create unordered list
<ul>
  <li>Unordered list item</li>
  <li>Unordered list item</li>
  <li>Unordered list item</li>
</ul>

<p></p>
<p>Add code by typing \`\`\` and enter</p>
<pre>
<code>
const usesend = new UseSend("us_12345");

// const usesend = new UseSend("us_12345", "https://app.usesend.com");

usesend.emails.send({
  to: "john@doe.com",
  from: "john@doe.com",
  subject: "Hello World!",
  html: "<p>Hello World!</p>",
  text: "Hello World!",
});
</code>
</pre>
`;

export type EditorProps = {
  onUpdate?: (content: TipTapEditor) => void;
  initialContent?: Content;
  variables?: Array<string>;
  uploadImage?: UploadFn;
  variableSuggestionsHelperText?: string;
  compact?: {
    label: string;
    placeholder: string;
    readOnly?: boolean;
    scrollable?: boolean;
  };
};

const compactFormatting = [
  { label: "Bold", icon: Bold, mark: "bold", toggle: "toggleBold" },
  { label: "Italic", icon: Italic, mark: "italic", toggle: "toggleItalic" },
  {
    label: "Underline",
    icon: UnderlineIcon,
    mark: "underline",
    toggle: "toggleUnderline",
  },
  {
    label: "Strikethrough",
    icon: Strikethrough,
    mark: "strike",
    toggle: "toggleStrike",
  },
  {
    label: "Bulleted list",
    icon: List,
    mark: "bulletList",
    toggle: "toggleBulletList",
  },
  {
    label: "Numbered list",
    icon: ListOrdered,
    mark: "orderedList",
    toggle: "toggleOrderedList",
  },
] as const;

export const Editor: React.FC<EditorProps> = ({
  onUpdate,
  initialContent,
  variables,
  uploadImage,
  variableSuggestionsHelperText,
  compact,
}) => {
  const menuContainerRef = useRef(null);

  const editor = useEditor({
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: cn(
          "unsend-prose w-full",
          compact && "break-words p-3 leading-relaxed",
          compact &&
            (compact.scrollable
              ? "min-h-[clamp(3rem,calc(var(--compact-editor-viewport-height,100dvh)*0.12),8rem)] max-h-[clamp(3rem,calc(var(--compact-editor-viewport-height,100dvh)*0.22),11rem)] overflow-y-auto overscroll-contain"
              : "min-h-32"),
        ),
        ...(compact && {
          role: "textbox",
          "aria-label": compact.label,
          "aria-multiline": "true",
        }),
      },
      handleDOMEvents: {
        keydown: (_view, event) => {
          // prevent default event listeners from firing when slash command is active
          if (["ArrowUp", "ArrowDown", "Enter"].includes(event.key)) {
            const slashCommand = document.querySelector("#slash-command");
            if (slashCommand) {
              return true;
            }
          }
        },
      },
    },
    extensions: compact
      ? [
          StarterKit.configure({
            blockquote: false,
            codeBlock: false,
            heading: false,
            horizontalRule: false,
          }),
          Underline,
          Link.configure({ openOnClick: false, defaultProtocol: "https" }),
          Placeholder.configure({ placeholder: compact.placeholder }),
        ]
      : extensions({ variables, uploadImage, variableSuggestionsHelperText }),
    onUpdate: ({ editor }) => {
      onUpdate?.(editor);
    },
    content: initialContent,
  });

  const readOnly = compact?.readOnly ?? false;
  useEffect(() => {
    editor?.setEditable(!readOnly, false);
  }, [editor, readOnly]);

  if (compact) {
    return (
      <div className="unsend-editor overflow-hidden rounded-md border bg-background text-foreground focus-within:border-ring">
        <div
          aria-label="Formatting"
          role="group"
          className="flex flex-wrap gap-0.5 border-b bg-muted/40 p-1.5"
        >
          {compactFormatting.map(({ label, icon: Icon, mark, toggle }) => (
            <Button
              key={mark}
              type="button"
              variant={editor?.isActive(mark) ? "secondary" : "ghost"}
              size="sm"
              className="w-8 px-0"
              aria-label={label}
              aria-pressed={editor?.isActive(mark) ?? false}
              title={label}
              disabled={!editor || readOnly}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor?.chain().focus()[toggle]().run()}
            >
              <Icon className="size-4" aria-hidden="true" />
            </Button>
          ))}
        </div>
        <EditorContent editor={editor} />
      </div>
    );
  }

  return (
    <div
      className="bg-white rounded-md text-black p-4 sm:p-8 unsend-editor light"
      ref={menuContainerRef}
    >
      <EditorContent editor={editor} className="min-h-[50vh]" />
      {editor ? <TextMenu editor={editor} /> : null}
      {editor ? <LinkMenu editor={editor} appendTo={menuContainerRef} /> : null}
    </div>
  );
};
