import { useContext, useEffect, useState } from "react";
import EmojiPicker, { EmojiStyle, Theme } from "emoji-picker-react";
import { ThemeContext } from "../context/ThemeContext";
import { X } from "lucide-react";

export default function EmojiPickerPopover({ onSelect, onClose }) {
  const { darkMode } = useContext(ThemeContext);
  const [pickerHeight, setPickerHeight] = useState(() =>
    typeof window !== "undefined"
      ? Math.min(340, Math.max(210, Math.floor(window.innerHeight * 0.42)))
      : 300
  );

  useEffect(() => {
    const updateHeight = () => {
      setPickerHeight(
        Math.min(340, Math.max(210, Math.floor(window.innerHeight * 0.42)))
      );
    };
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, []);

  return (
    <div className="absolute bottom-14 left-2 right-2 sm:left-3 sm:right-auto z-30 w-auto sm:w-[340px] max-w-[340px] shadow-2xl rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#202c33]">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#182229]">
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          Emojis
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          aria-label="Close emoji picker"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <EmojiPicker
        theme={darkMode ? Theme.DARK : Theme.LIGHT}
        emojiStyle={EmojiStyle.NATIVE}
        onEmojiClick={(emojiData) => onSelect(emojiData.emoji)}
        width="100%"
        height={pickerHeight}
        searchPlaceholder="Search emoji..."
        previewConfig={{ showPreview: false }}
        skinTonesDisabled={false}
        lazyLoadEmojis={true}
      />
    </div>
  );
}
