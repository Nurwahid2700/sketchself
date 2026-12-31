import { BookOpen, Pencil, Trash2 } from 'lucide-react';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import type { Book } from '@/types/models';

interface BookCardProps {
  book: Book;
  onOpen: (book: Book) => void;
  onRename: (book: Book) => void;
  onDelete: (book: Book) => void;
}

export function BookCard({ book, onOpen, onRename, onDelete }: BookCardProps) {
  const coverUrl = useObjectUrl(book.coverBlob);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((book.lastReadPage / Math.max(1, book.pageCount)) * 100))
  );

  return (
    <article className="group rounded-card bg-card border border-border overflow-hidden shadow-soft flex flex-col transition-shadow hover:shadow-soft-lg">
      <button
        type="button"
        onClick={() => onOpen(book)}
        aria-label={`Buka buku ${book.title}`}
        className="relative aspect-[3/4] w-full bg-bg overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={`Sampul ${book.title}`}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-text-secondary">
            <BookOpen className="w-10 h-10 mb-2 opacity-60" />
            <span className="text-xs text-center line-clamp-2">{book.title}</span>
          </div>
        )}
      </button>

      <div className="p-3.5 flex-1 flex flex-col">
        <button
          type="button"
          onClick={() => onOpen(book)}
          className="text-left font-semibold text-sm text-text line-clamp-2 hover:text-accent transition-colors"
        >
          {book.title}
        </button>

        <div className="mt-1.5 text-xs text-text-secondary">
          Hal. {book.lastReadPage} dari {book.pageCount}
        </div>

        <div className="mt-2 h-1.5 w-full rounded-full bg-bg overflow-hidden">
          <div
            className="h-full bg-accent-secondary rounded-full transition-all"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="mt-3 pt-2.5 border-t border-border flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => onRename(book)}
            aria-label={`Ganti nama ${book.title}`}
            title="Ganti nama"
            className="p-2 rounded-lg text-text-secondary hover:text-text hover:bg-bg transition-colors"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(book)}
            aria-label={`Hapus ${book.title}`}
            title="Hapus buku"
            className="p-2 rounded-lg text-text-secondary hover:text-accent hover:bg-bg transition-colors"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
