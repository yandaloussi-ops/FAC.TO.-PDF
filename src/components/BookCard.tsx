import React, { useState } from 'react';
import { Book } from '../types';
import { BookOpen, Lock, CheckCircle2, ShoppingBag, Eye, Sparkles } from 'lucide-react';
import { generateDefaultCoverSvg } from '../utils/storage';

interface BookCardProps {
  book: Book;
  isAcquired: boolean;
  onOpenDetails: (book: Book) => void;
  onOpenReader: (book: Book) => void;
  onQuickBuy?: (book: Book) => void;
  isVisitorMode?: boolean;
  lang: 'fr' | 'ar';
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  isAcquired,
  onOpenDetails,
  onOpenReader,
  onQuickBuy,
  isVisitorMode = false,
  lang,
}) => {
  const [imgSrc, setImgSrc] = useState<string>(
    book.coverImage && (book.coverImage.startsWith('data:') || book.coverImage.startsWith('http'))
      ? book.coverImage
      : generateDefaultCoverSvg(lang === 'ar' && book.titleAr ? book.titleAr : book.title, book.author, book.faculty)
  );

  // Dual Pricing: Always compute both Subsidized Student Price & Original Public Price
  const studentPrice = Number(book.priceMAD ?? 0);
  const originalPrice = book.publicPriceMAD || (book.isFree ? 0 : Math.round(studentPrice * 1.5));

  const handleCoverClick = () => {
    if (isAcquired) {
      onOpenReader(book);
    } else if (onQuickBuy) {
      onQuickBuy(book);
    } else {
      onOpenDetails(book);
    }
  };

  return (
    <div className="group flex flex-col bg-white border border-stone-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-lg hover:-translate-y-1 transition-all duration-300">
      {/* Book Cover Area — Acts directly as the interactive portal & link to purchase or read */}
      <div
        onClick={handleCoverClick}
        className="relative aspect-[3/4] bg-stone-100 overflow-hidden cursor-pointer flex items-center justify-center group/cover"
        title={
          isAcquired
            ? (lang === 'fr' ? 'Cliquez pour lire dans le lecteur sécurisé' : 'انقر للمطالعة داخل القارئ المشفر')
            : (lang === 'fr' ? 'Accéder au cours (Tarif préférentiel étudiant)' : 'انقر للاقتناء بالتعريفة التفضيلية المخصصة للطلبة')
        }
      >
        <img
          src={imgSrc}
          alt={book.title}
          onError={() => {
            setImgSrc(generateDefaultCoverSvg(book.title, book.author, book.faculty));
          }}
          className="w-full h-full object-cover group-hover/cover:scale-105 transition-transform duration-500"
          referrerPolicy="no-referrer"
          loading="lazy"
        />

        {/* Hover overlay hint */}
        <div className="absolute inset-0 bg-stone-950/50 opacity-0 group-hover/cover:opacity-100 transition-opacity duration-300 flex items-center justify-center p-3 text-center">
          {isAcquired ? (
            <span className="bg-emerald-600 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl shadow-lg flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Lire le livre' : 'قراءة الكتاب'}</span>
            </span>
          ) : (
            <span className="bg-amber-500 text-stone-950 font-black text-xs px-4 py-2 rounded-xl shadow-lg flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-stone-950" />
              <span>{lang === 'fr' ? 'Acquérir le livre' : 'اقتناء الكتاب'}</span>
            </span>
          )}
        </div>

        {/* Overlay DRM marker */}
        <div className="absolute top-2.5 right-2.5">
          {isAcquired ? (
            <span className="flex items-center gap-1 bg-emerald-900/90 backdrop-blur-xs text-white text-[11px] font-bold px-2 py-0.5 rounded-lg shadow-sm border border-emerald-500/30">
              <CheckCircle2 className="w-3 h-3 text-emerald-300" />
              <span>{lang === 'fr' ? 'Mémorisé' : 'مقتنى'}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 bg-rose-950/90 backdrop-blur-xs text-rose-200 text-[10.5px] font-bold px-2.5 py-1 rounded-lg shadow-md border border-rose-500/40">
              <Lock className="w-3.5 h-3.5 text-rose-400" />
              <span>{lang === 'fr' ? '🔒 Verrouillé (DRM)' : '🔒 مقفل ومحمي (DRM)'}</span>
            </span>
          )}
        </div>

        {/* Visitor / Student pricing badge on cover */}
        {isVisitorMode && !book.isFree && (
          <div className="absolute bottom-2.5 left-2.5">
            <span className="bg-amber-500/90 backdrop-blur-xs text-stone-950 text-[10px] font-black px-2 py-0.5 rounded-md shadow-xs">
              {lang === 'fr' ? 'Tarif Visiteur' : 'تعريفة الزوار'}
            </span>
          </div>
        )}
      </div>

      {/* Book Meta & Details */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Metadata */}
          <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-1.5">
            <span className="font-semibold text-stone-700 truncate max-w-[130px]">{book.facultyLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{book.semester}</span>
            <span aria-hidden="true">·</span>
            <span>{book.totalPages} {lang === 'fr' ? 'pages' : 'ص'}</span>
          </div>

          {(book.specialty || book.module) && (
            <div className="flex flex-wrap items-center gap-1 mb-1.5">
              {book.specialty && (
                <span className="text-[9.5px] font-bold text-amber-900 bg-amber-50/90 px-1.5 py-0.5 rounded border border-amber-200/80 truncate max-w-[180px]" title={book.specialty}>
                  {lang === 'ar' && book.specialtyAr ? book.specialtyAr : book.specialty}
                </span>
              )}
              {book.module && (
                <span className="text-[9.5px] font-semibold text-emerald-900 bg-emerald-50/90 px-1.5 py-0.5 rounded border border-emerald-200/80 truncate max-w-[180px]" title={book.module}>
                  {lang === 'ar' && book.moduleAr ? book.moduleAr : book.module}
                </span>
              )}
            </div>
          )}

          <h3
            onClick={() => onOpenDetails(book)}
            className="text-sm font-bold text-stone-900 line-clamp-2 hover:text-amber-800 transition-colors cursor-pointer leading-snug mb-1"
            title={lang === 'ar' && book.titleAr ? book.titleAr : book.title}
          >
            {lang === 'ar' && book.titleAr ? book.titleAr : book.title}
          </h3>

          <p className="text-xs text-stone-500 line-clamp-1 mb-3">
            {book.author} · {book.university}
          </p>
        </div>

        {/* Action and Dual Price footer (Subsidized Student Price + Original Price) */}
        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            {book.isFree ? (
              <span className="text-sm font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                {lang === 'fr' ? 'Gratuit' : 'مجاني'}
              </span>
            ) : (
              <div className="flex flex-col gap-0.5">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-emerald-700 font-black text-base tabular-nums">
                    {isVisitorMode ? originalPrice : studentPrice}{' '}
                    <span className="text-[11px] font-bold">
                      {lang === 'fr' ? 'DH' : 'درهم'}
                    </span>
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {isVisitorMode
                      ? lang === 'fr'
                        ? 'Tarif Public'
                        : 'الثمن الأصلي'
                      : lang === 'fr'
                      ? 'Tarif Étudiant'
                      : 'الثمن المدعم'}
                  </span>
                </div>
                <div className="text-[11px] text-stone-500 flex items-center gap-1">
                  <span>
                    {isVisitorMode
                      ? lang === 'fr'
                        ? 'Tarif étudiant :'
                        : 'الثمن المدعم للطلبة:'
                      : lang === 'fr'
                      ? 'Prix original :'
                      : 'الثمن الأصلي:'}
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      isVisitorMode ? 'text-emerald-700' : 'line-through text-rose-500/80'
                    }`}
                  >
                    {isVisitorMode ? studentPrice : originalPrice}{' '}
                    {lang === 'fr' ? 'DH' : 'درهم'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {isAcquired ? (
              <button
                type="button"
                onClick={() => onOpenReader(book)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>{lang === 'fr' ? 'Lire le livre' : 'قراءة الكتاب'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCoverClick}
                className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-stone-950" />
                <span>{lang === 'fr' ? 'Acquérir le livre' : 'اقتناء الكتاب'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
