import React, { useState } from 'react';
import { Professor } from '../types';
import { UNIVERSITIES_DATABASE } from '../data/mockBooks';
import { useAcademicStructure, registerDynamicAcademicUnit } from '../utils/academicStructureStorage';
import {
  X,
  Award,
  Sparkles,
  CheckCircle2,
  Building2,
  CreditCard,
  Mail,
  User,
  ShieldCheck,
  BookOpen,
  KeyRound,
  AlertCircle,
  PlusCircle,
  Layers,
} from 'lucide-react';
import { saveProfessorToFirestore } from '../services/firestoreService';
interface ProfessorRegisterModalProps {
  onRegisterProfessor: (newProf: Professor) => void;
  onClose: () => void;
  onOpenTerms?: (target?: 'guide_professor' | 'terms_contract' | 'cndp_privacy') => void;
  lang: 'fr' | 'ar';
}

export const ProfessorRegisterModal: React.FC<ProfessorRegisterModalProps> = ({
  onRegisterProfessor,
  onClose,
  onOpenTerms,
  lang,
}) => {
  const { specialties, modules } = useAcademicStructure();

  const [fullName, setFullName] = useState('');
  const [title, setTitle] = useState('Professeur de l\'Enseignement Supérieur (PES)');
  const [email, setEmail] = useState('');
  const [selectedUniversityCode, setSelectedUniversityCode] = useState(UNIVERSITIES_DATABASE[0].code);
  const [selectedFaculty, setSelectedFaculty] = useState(UNIVERSITIES_DATABASE[0].faculties[0]);
  const [selectedSpecialty, setSelectedSpecialty] = useState(specialties[0]?.nameFr || 'Droit Privé en Français');
  
  // Custom Dynamic Specialty State
  const [isCustomSpecialty, setIsCustomSpecialty] = useState(false);
  const [customSpecialtyFr, setCustomSpecialtyFr] = useState('');
  const [customSpecialtyAr, setCustomSpecialtyAr] = useState('');
  const [customSpecialtyCycle, setCustomSpecialtyCycle] = useState<'Licence' | 'Master' | 'Doctorat' | 'Ingénieur' | 'Médecine'>('Licence');

  // Module / Unit State
  const [selectedModule, setSelectedModule] = useState(modules[0]?.nameFr || '');
  const [isCustomModule, setIsCustomModule] = useState(false);
  const [customModuleFr, setCustomModuleFr] = useState('');
  const [customModuleAr, setCustomModuleAr] = useState('');

  // Notification of added structure
  const [structureAddedNotice, setStructureAddedNotice] = useState<string | null>(null);
  const [collectionMode, setCollectionMode] = useState<'platform' | 'professor_direct'>('platform');
  const [bankRib, setBankRib] = useState('');
  const [bankName, setBankName] = useState('Attijariwafa Bank');
  const [phone, setPhone] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [confirmPinCode, setConfirmPinCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proposedBookTitle, setProposedBookTitle] = useState('');
  const [proposedStudentPrice, setProposedStudentPrice] = useState('35');
  const [proposedPublicPrice, setProposedPublicPrice] = useState('55');
  const [isSuccess, setIsSuccess] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(true);

  const currentUniv = UNIVERSITIES_DATABASE.find((u) => u.code === selectedUniversityCode) || UNIVERSITIES_DATABASE[0];

  const handleUniversityChange = (code: string) => {
    setSelectedUniversityCode(code);
    const u = UNIVERSITIES_DATABASE.find((item) => item.code === code);
    if (u && u.faculties.length > 0) {
      setSelectedFaculty(u.faculties[0]);
    }
  };

  const inferFacultyCode = (fac: string): string => {
    const lower = fac.toLowerCase();
    if (lower.includes('droit') || lower.includes('juridique') || lower.includes('fsjp')) return 'droit';
    if (lower.includes('eco') || lower.includes('gestion') || lower.includes('fseg') || lower.includes('encg')) return 'economie';
    if (lower.includes('med') || lower.includes('pharma') || lower.includes('fmp')) return 'medecine';
    if (lower.includes('sci') || lower.includes('tech') || lower.includes('fs') || lower.includes('ensa') || lower.includes('fst')) return 'sciences';
    if (lower.includes('lett') || lower.includes('humain') || lower.includes('flsh')) return 'lettres';
    if (lower.includes('theol') || lower.includes('chari') || lower.includes('relig') || lower.includes('quaraouiyine') || lower.includes('foe')) return 'theologie';
    return 'droit';
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !email.trim()) return;

    if (isCustomSpecialty && !customSpecialtyFr.trim()) {
      setErrorMsg(
        lang === 'fr'
          ? 'Veuillez saisir l\'intitulé de la nouvelle filière à ajouter.'
          : 'يرجى كتابة اسم التخصص الجديد لإضافته.'
      );
      return;
    }

    if (!pinCode.trim() || pinCode.trim().length < 4) {
      setErrorMsg(
        lang === 'fr'
          ? 'Le code secret (PIN) doit comporter au moins 4 chiffres ou caractères.'
          : 'يجب أن يتكون القن السري من 4 خانات على الأقل.'
      );
      return;
    }

    if (pinCode.trim() !== confirmPinCode.trim()) {
      setErrorMsg(
        lang === 'fr'
          ? 'Les deux codes secrets ne correspondent pas.'
          : 'القن السري وتأكيده غير متطابقين.'
      );
      return;
    }

    if (!termsAccepted) {
      setErrorMsg(
        lang === 'fr'
          ? 'Veuillez cocher votre acceptation du contrat d\'adhésion enseignant et du traitement des données pour finaliser l\'inscription.'
          : 'يرجى التأشير بالموافقة على عقد استعمال التطبيق للأستاذ وميثاق حماية المعطيات الشخصية لاستكمال التسجيل.'
      );
      return;
    }

    // Determine final specialty & module
    const finalSpecialty = isCustomSpecialty && customSpecialtyFr.trim()
      ? customSpecialtyFr.trim()
      : selectedSpecialty;

    const finalSpecialtyAr = isCustomSpecialty && customSpecialtyAr.trim()
      ? customSpecialtyAr.trim()
      : finalSpecialty;

    const finalModule = isCustomModule && customModuleFr.trim()
      ? customModuleFr.trim()
      : (selectedModule.trim() || proposedBookTitle.trim() || undefined);

    const finalModuleAr = isCustomModule && customModuleAr.trim()
      ? customModuleAr.trim()
      : finalModule;

    // Dynamically register in application structure if custom or present
    if (isCustomSpecialty || isCustomModule || finalModule) {
      registerDynamicAcademicUnit({
        specialtyName: finalSpecialty,
        specialtyNameAr: finalSpecialtyAr,
        moduleName: finalModule,
        moduleNameAr: finalModuleAr,
        facultyCode: inferFacultyCode(selectedFaculty),
        cycle: customSpecialtyCycle,
        createdBy: fullName.trim(),
      });
    }

    if (isCustomSpecialty || isCustomModule) {
      setStructureAddedNotice(
        lang === 'fr'
          ? `La filière "${finalSpecialty}" ${finalModule ? `et le module "${finalModule}"` : ''} ont été intégrés à la structure permanente de l'application !`
          : `تم إدراج تخصص "${finalSpecialty}" ${finalModule ? `ووحدة "${finalModule}"` : ''} بنجاح في البنية الأكاديمية للتطبيق!`
      );
    }

    const newProf: Professor = {
      id: `prof-${Date.now()}`,
      fullName: fullName.trim().startsWith('Pr.') ? fullName.trim() : `Pr. ${fullName.trim()}`,
      title: title.trim(),
      email: email.trim().toLowerCase(),
      university: `${currentUniv.nameFr} (${currentUniv.code})`,
      faculty: `${selectedFaculty} · ${finalSpecialty}`,
      specialty: finalSpecialty,
      module: finalModule,
      bankRib: bankRib.trim(),
      bankName: bankName.trim(),
      phone: phone.trim() || undefined,
      collectionMode,
      directCollectionAccount: collectionMode === 'professor_direct' ? bankRib.trim() : undefined,
      royaltyPercentage: 80, // Default 80% to professor, 20% platform share
      totalSalesCount: 0,
      totalEarningsMAD: 0,
      paidAmountMAD: 0,
      pendingPayoutMAD: 0,
      pinCode: pinCode.trim(),
      status: 'active',
    };
// حفظ بيانات الأستاذ سحابياً في Firestore
saveProfessorToFirestore(newProf);
    onRegisterProfessor(newProf);
    setIsSuccess(true);
    setTimeout(() => {
      onClose();
    }, 3200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 my-8">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-stone-200 mb-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-50 text-amber-700 rounded-2xl border border-amber-200 shadow-xs">
              <Award className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-stone-900">
                  {lang === 'fr' ? 'Espace Enseignants · Inscription Gratuite' : 'فضاء الأساتذة · انخراط وتسجيل الأساتذة والمؤلفين'}
                </h2>
                <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-300">
                  0 DH · اشتراك مجاني مدى الحياة
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                {lang === 'fr'
                  ? 'Publiez vos polycopiés, conservez vos droits d\'auteur avec protection DRM et touchez vos royalties en toute transparence.'
                  : 'انضم لمنصة FAC en PDF مجاناً: حماية رقمية مانعة للنسخ لمطبوعاتك، وتحصيل مباشر لحقوق التأليف.'}
              </p>
            </div>
          </div>

          <button onClick={onClose} className="p-2 text-stone-400 hover:text-stone-900 rounded-xl hover:bg-stone-100 cursor-pointer transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSuccess ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto mb-2 shadow-inner">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h3 className="text-xl font-black text-stone-900">
              {lang === 'fr' ? 'Bienvenue Pr. ' + fullName : 'أهلاً وسهلاً بك يا أستاذ! تم التسجيل بنجاح'}
            </h3>
            <p className="text-xs text-stone-600 max-w-md mx-auto leading-relaxed">
              {lang === 'fr'
                ? 'Votre compte enseignant certifié a été activé gratuitement. Vos coordonnées bancaires ont été enregistrées pour les versements automatiques de vos droits.'
                : 'تم تفعيل حسابك الأستاذ المعتمد مجاناً. تم ربط بياناتك البنكية لتحويل مستحقات حقوق تأليف مقرراتك مباشرة.'}
            </p>

            {structureAddedNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl max-w-md mx-auto text-xs font-semibold text-emerald-900 flex items-center justify-center gap-2 shadow-xs animate-in zoom-in-95">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{structureAddedNotice}</span>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4 text-xs">
            {/* Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-bold text-stone-800 mb-1">
                  {lang === 'fr' ? 'Nom et Prénom du Professeur' : 'الاسم الكامل للأستاذ'} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Pr. Hassan Berrada"
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-800 mb-1">
                  {lang === 'fr' ? 'Grade / Titre Académique' : 'الرتبة والصفة الأكاديمية'}
                </label>
                <select
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="Professeur de l'Enseignement Supérieur (PES)">Professeur de l'Enseignement Supérieur (PES) / أستاذ التعليم العالي</option>
                  <option value="Professeur Habilité (PH)">Professeur Habilité (PH) / أستاذ مؤهل</option>
                  <option value="Professeur Assistant (PA)">Professeur Assistant (PA) / أستاذ مساعد</option>
                  <option value="Docteur Chercheur">Docteur Chercheur / دكتور باحث</option>
                </select>
              </div>
            </div>

            {/* Cascading University & Faculty Selection from the Database */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-bold text-stone-800 mb-1 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>{lang === 'fr' ? 'Université de Rattachement (12 Universités)' : 'الجامعة'}</span>
                </label>
                <select
                  value={selectedUniversityCode}
                  onChange={(e) => handleUniversityChange(e.target.value)}
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-semibold text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {UNIVERSITIES_DATABASE.map((u) => (
                    <option key={u.id} value={u.code}>
                      {u.nameFr} ({u.code}) · {u.city}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-800 mb-1">
                  {lang === 'fr' ? 'Faculté / Établissement de l\'Université' : 'الكلية أو المؤسسة التابعة للجامعة'}
                </label>
                <select
                  value={selectedFaculty}
                  onChange={(e) => setSelectedFaculty(e.target.value)}
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs font-semibold text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {currentUniv.faculties.map((fac, idx) => (
                    <option key={idx} value={fac}>
                      {fac}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Specialty (Filière) Section */}
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-stone-900 flex items-center gap-1.5 text-xs">
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>{lang === 'fr' ? 'Discipline & Filière Enseignée' : 'الشعبة والتخصص الأكاديمي'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomSpecialty(!isCustomSpecialty)}
                  className="text-[11px] font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>
                    {isCustomSpecialty
                      ? (lang === 'fr' ? 'Choisir dans la liste existante' : 'اختيار من القائمة الجاهزة')
                      : (lang === 'fr' ? '+ Ajouter une nouvelle filière' : '+ إضافة تخصص جديد')}
                  </span>
                </button>
              </div>

              {!isCustomSpecialty ? (
                <select
                  value={selectedSpecialty}
                  onChange={(e) => setSelectedSpecialty(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300 rounded-xl text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                >
                  {specialties.map((sp) => (
                    <option key={sp.id} value={sp.nameFr}>
                      {sp.facultyCode} · {sp.nameFr} ({sp.cycle}){sp.isCustom ? ' ★ [مخصص]' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="p-3 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2 animate-in fade-in">
                  <div className="text-[11px] font-bold text-amber-900 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {lang === 'fr'
                        ? 'Enregistrement d\'une nouvelle filière dans la structure de l\'application :'
                        : 'إضافة تخصص أكاديمي جديد إلى بنية التطبيق وقاعدة البيانات :'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                        {lang === 'fr' ? 'Intitulé de la filière (Français) *' : 'اسم التخصص (بالفرنسية) *'}
                      </label>
                      <input
                        type="text"
                        required={isCustomSpecialty}
                        value={customSpecialtyFr}
                        onChange={(e) => setCustomSpecialtyFr(e.target.value)}
                        placeholder="Ex: Droit Notarial & Foncier / Intelligence Artificielle..."
                        className="w-full p-2 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                        {lang === 'fr' ? 'Intitulé de la filière (Arabe - Optionnel)' : 'اسم التخصص (بالعربية - اختياري)'}
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={customSpecialtyAr}
                        onChange={(e) => setCustomSpecialtyAr(e.target.value)}
                        placeholder="مثال: التوثيق والعقود / هندسة البرمجيات..."
                        className="w-full p-2 bg-white border border-amber-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 text-right"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                      {lang === 'fr' ? 'Cycle d\'enseignement' : 'السلك الأكاديمي'}
                    </label>
                    <select
                      value={customSpecialtyCycle}
                      onChange={(e) => setCustomSpecialtyCycle(e.target.value as any)}
                      className="w-full p-1.5 bg-white border border-amber-300 rounded-lg text-xs text-stone-900"
                    >
                      <option value="Licence">Licence Fondamentale / Professionnelle (الإجازة)</option>
                      <option value="Master">Master & Master Spécialisé (الماستر)</option>
                      <option value="Doctorat">Doctorat (الدكتوراه)</option>
                      <option value="Ingénieur">Cycle Ingénieur d'État (سلك المهندسين)</option>
                      <option value="Médecine">Études Médicales & Pharmaceutiques (الدراسات الطبية)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Module d'enseignement Section */}
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-stone-900 flex items-center gap-1.5 text-xs">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{lang === 'fr' ? 'Module ou Unité d\'Enseignement' : 'الوحدة أو المادة الأكاديمية المدرّسة'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomModule(!isCustomModule)}
                  className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>
                    {isCustomModule
                      ? (lang === 'fr' ? 'Choisir parmi les modules existants' : 'اختيار من قائمة الوحدات')
                      : (lang === 'fr' ? '+ Ajouter un nouveau module' : '+ إضافة وحدة تعليمية جديدة')}
                  </span>
                </button>
              </div>

              {!isCustomModule ? (
                <select
                  value={selectedModule}
                  onChange={(e) => setSelectedModule(e.target.value)}
                  className="w-full p-2.5 bg-white border border-stone-300 rounded-xl text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                >
                  <option value="">
                    {lang === 'fr' ? '-- Sélectionner un module ou cliquer sur + Ajouter --' : '-- اختر الوحدة أو اضغط على + إضافة --'}
                  </option>
                  {modules.map((mod) => (
                    <option key={mod.id} value={mod.nameFr}>
                      {mod.nameFr} ({mod.semester || 'Tous'}){mod.isCustom ? ' ★ [مخصص]' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="p-3 bg-emerald-50/80 border border-emerald-300 rounded-xl space-y-2 animate-in fade-in">
                  <div className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {lang === 'fr'
                        ? 'Enregistrement d\'un nouveau module dans la base générale :'
                        : 'إدراج وحدة أكاديمية جديدة في بنية المقررات :'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                        {lang === 'fr' ? 'Intitulé du module (Français) *' : 'اسم المادة أو الوحدة (بالفرنسية) *'}
                      </label>
                      <input
                        type="text"
                        value={customModuleFr}
                        onChange={(e) => setCustomModuleFr(e.target.value)}
                        placeholder="Ex: Droit Pénal des Affaires / Machine Learning..."
                        className="w-full p-2 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                        {lang === 'fr' ? 'Intitulé du module (Arabe - Optionnel)' : 'اسم الوحدة (بالعربية - اختياري)'}
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={customModuleAr}
                        onChange={(e) => setCustomModuleAr(e.target.value)}
                        placeholder="مثال: القانون الجنائي للأعمال / تعلم الآلة..."
                        className="w-full p-2 bg-white border border-emerald-300 rounded-lg text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-right"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Contact Email & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block font-bold text-stone-800 mb-1 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-stone-500" />
                  <span>{lang === 'fr' ? 'E-mail Professionnel / Institutionnel' : 'البريد المهني / الجامعي'}</span> <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom.prof@universite.ac.ma"
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-800 mb-1">
                  {lang === 'fr' ? 'Téléphone / WhatsApp Professionnel' : 'رقم الهاتف للتواصل الإداري'}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+212 6..."
                  className="w-full p-2.5 bg-stone-50 border border-stone-300 rounded-xl text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {/* Code Secret Confidentiel (PIN) */}
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <KeyRound className="w-4 h-4 text-amber-600" />
                <span>{lang === 'fr' ? 'Définir votre Code Secret Personnel (PIN de Connexion)' : 'تحديد القن السري الخاص بك (PIN للدخول)'}</span>
                <span className="text-rose-500">*</span>
              </div>
              <p className="text-[11px] text-stone-600">
                {lang === 'fr'
                  ? 'Ce code secret vous permettra d\'accéder à votre profil enseignant et gérer vos publications en toute sécurité.'
                  : 'ستستخدم هذا القن السري للدخول إلى بروفايلك وإدارة مقرراتك وسحب مستحقاتك.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Code Secret (Min. 4 caractères)' : 'القن السري (4 خانات فأكثر)'}
                  </label>
                  <input
                    type="password"
                    required
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="••••••"
                    className="w-full p-2.5 bg-white border border-stone-300 rounded-xl text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Confirmer le Code Secret' : 'تأكيد القن السري'}
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPinCode}
                    onChange={(e) => setConfirmPinCode(e.target.value)}
                    placeholder="••••••"
                    className="w-full p-2.5 bg-white border border-stone-300 rounded-xl text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Optional First Book / Lecture Note Proposal + Dual Pricing */}
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-2xl space-y-2.5">
              <div>
                <label className="block font-bold text-stone-800 mb-1 flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-amber-600" />
                  <span>{lang === 'fr' ? 'Titre de votre premier polycopié ou livre à publier (Optionnel)' : 'عنوان أول مطبوع أو كتاب ترغب بنشره في المنصة (اختياري)'}</span>
                </label>
                <input
                  type="text"
                  value={proposedBookTitle}
                  onChange={(e) => setProposedBookTitle(e.target.value)}
                  placeholder="Ex: Précis de Droit des Sociétés Commerciales (S4)"
                  className="w-full p-2.5 bg-white border border-stone-300 rounded-xl text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                    {lang === 'fr' ? 'Prix Étudiant Subventionné (DH)' : 'الثمن المدعم للطلبة (درهم)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={proposedStudentPrice}
                    onChange={(e) => setProposedStudentPrice(e.target.value)}
                    placeholder="35"
                    className="w-full p-2 bg-emerald-50/50 border border-emerald-300 rounded-xl text-xs font-mono font-bold text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Prix de Vente Public (DH)' : 'ثمن البيع للعموم (درهم)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={proposedPublicPrice}
                    onChange={(e) => setProposedPublicPrice(e.target.value)}
                    placeholder="55"
                    className="w-full p-2 bg-white border border-stone-300 rounded-xl text-xs font-mono font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>
            </div>

            {/* Step-by-step Clear Collection Mode & Bank Details */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3.5">
              <div className="font-bold text-stone-900 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>
                    {lang === 'fr'
                      ? 'Mode d\'Encaissement & Compte Bancaire (Très Simple)'
                      : 'طريقة تحصيل ثمن الكتب والحساب البنكي (بكل وضوح وبساطة)'}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                  {lang === 'fr' ? '80% Professeur · 20% Plateforme' : '80% للأستاذ · 20% للمنصة'}
                </span>
              </div>

              {/* 2-Card Clear Choice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCollectionMode('platform')}
                  className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer ${
                    collectionMode === 'platform'
                      ? 'border-emerald-600 bg-emerald-50/90 shadow-sm'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`text-xs font-black ${collectionMode === 'platform' ? 'text-emerald-900' : 'text-stone-800'}`}>
                      {lang === 'fr' ? '1. Compte de la Plateforme (Recommandé)' : '1. التحصيل عبر حساب المنصة (الأسهل)'}
                    </span>
                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      collectionMode === 'platform' ? 'border-emerald-600 bg-emerald-600' : 'border-stone-300'
                    }`}>
                      {collectionMode === 'platform' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {lang === 'fr'
                      ? 'Les étudiants paient sur le compte de la plateforme, et la plateforme vous vire automatiquement 80% nets sur votre RIB.'
                      : 'الطلبة يؤدون في حساب المنصة، وتقوم المنصة بتحويل نصيبك الصافي (80%) مباشرة إلى حسابك البنكي.'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCollectionMode('professor_direct')}
                  className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer ${
                    collectionMode === 'professor_direct'
                      ? 'border-indigo-600 bg-indigo-50/90 shadow-sm'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`text-xs font-black ${collectionMode === 'professor_direct' ? 'text-indigo-900' : 'text-stone-800'}`}>
                      {lang === 'fr' ? '2. Votre Compte Direct (100% → 20%)' : '2. التحصيل المباشر لحسابك (100%)'}
                    </span>
                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      collectionMode === 'professor_direct' ? 'border-indigo-600 bg-indigo-600' : 'border-stone-300'
                    }`}>
                      {collectionMode === 'professor_direct' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {lang === 'fr'
                      ? 'Votre RIB s\'affiche aux étudiants : vous recevez 100% directement, puis vous transférez 20% à la plateforme.'
                      : 'يظهر رقم حسابك للطلبة في لوحة الأداء: تستقبل 100% مباشرة، ثم تحوّل نصيب المنصة (20%) لاحقاً.'}
                  </p>
                </button>
              </div>

              {collectionMode === 'professor_direct' && (
                <div className="p-2.5 bg-indigo-100/70 border border-indigo-200 rounded-xl text-[11px] text-indigo-950 font-semibold leading-relaxed">
                  {lang === 'fr'
                    ? '💡 Important : Votre RIB ci-dessous sera affiché aux étudiants pour l\'achat de vos livres. L\'administration reste chargée d\'activer l\'accès étudiant dès réception du reçu.'
                    : '💡 تنبيه واضح: سيظهر رقم الحساب الذي تدخله أدناه تلقائياً للطلبة عند اقتناء كتبك. وتبقى الإدارة هي المكلفة بتفعيل الكتاب للطالب فور توصله بالوصل.'}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    {lang === 'fr' ? 'Banque Domiciliataire / Cash Plus' : 'اسم البنك أو الوكالة'}
                  </label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full p-2.5 border border-stone-300 rounded-xl text-xs bg-white"
                  >
                    <option value="Attijariwafa Bank">Attijariwafa Bank / التجاري وفا بنك</option>
                    <option value="Banque Populaire (BP)">Banque Populaire / البنك الشعبي</option>
                    <option value="Bank of Africa (BMCE)">Bank of Africa (BMCE) / بنك أوف أفريقيا</option>
                    <option value="Al Barid Bank">Al Barid Bank / البريد بنك</option>
                    <option value="CIH Bank">CIH Bank / بنك القرض العقاري والسياحي</option>
                    <option value="Cash Plus">Cash Plus / كاش بلوس</option>
                    <option value="Crédit du Maroc (CDM)">Crédit du Maroc / مصرف المغرب</option>
                    <option value="Société Générale Maroc">Société Générale Maroc / الشركة العامة</option>
                    <option value="BMCI">BMCI / البنك المغربي للتجارة والصناعة</option>
                    <option value="Crédit Agricole du Maroc (CAM)">Crédit Agricole / القرض الفلاحي للمغرب</option>
                    <option value="CFG Bank">CFG Bank / سي إف جي بنك</option>
                    <option value="Umnia Bank">Umnia Bank / أمنية بنك</option>
                    <option value="Bank Assafa">Bank Assafa / بنك الصفاء</option>
                    <option value="Autre Banque">Autre Banque Marocaine / بنك مغربي آخر</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    {collectionMode === 'professor_direct'
                      ? (lang === 'fr' ? 'Votre RIB / Compte affiché aux étudiants (24 chiffres) *' : 'رقم حسابك (RIB) الذي سيظهر للطلبة للتحويل (24 رقماً) *')
                      : (lang === 'fr' ? 'Votre RIB pour recevoir vos 80% (24 chiffres) *' : 'رقم حسابك البنكي لاستلام 80% (24 رقماً) *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={bankRib}
                    onChange={(e) => setBankRib(e.target.value)}
                    placeholder="011 780 0000000000000000 00"
                    dir="ltr"
                    className="w-full p-2.5 border border-stone-300 rounded-xl text-xs font-mono bg-white"
                  />
                </div>
              </div>
            </div>

            {/* Full Professor Onboarding Contract + Mandatory Approval */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200">
                <span className="text-xs font-black text-stone-900">
                  {lang === 'fr'
                    ? '📜 Contrat d\'Adhésion Enseignant & Auteur — FAC en PDF'
                    : '📜 عقد انضمام أستاذ ومؤلف إلى منصة FAC en PDF'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {lang === 'fr' ? 'Adhésion 0 DH · 80% / 20%' : 'انخراط مجاني · 80% / 20%'}
                </span>
              </div>

              <div className="max-h-44 overflow-y-auto bg-white border border-stone-200 rounded-xl p-3 space-y-2 text-[11px] text-stone-700 leading-relaxed">
                <p>
                  <strong>{lang === 'fr' ? '1. Adhésion gratuite :' : '1. مجانية الانضمام:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'L\'adhésion à la plateforme est 100% gratuite (0 DH) sans abonnement.'
                    : 'الانضمام إلى فضاء الأساتذة مجاني بالكامل (0 درهم) بدون أي رسوم اشتراك.'}
                </p>
                <p>
                  <strong>{lang === 'fr' ? '2. Propriété intellectuelle & DRM :' : '2. الملكية الفكرية والحماية DRM:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'L\'enseignant conserve l\'intégralité de ses droits moraux et patrimoniaux. La plateforme déploie ses mécanismes DRM (filigrane nominatif, session unique, anti-téléchargement).'
                    : 'يحتفظ الأستاذ بكامل حقوقه المعنوية والمادية، وتوفر المنصة آليات الحماية الرقمية المتاحة (DRM، العلامة المائية، الجلسة الفردية) للحد من القرصنة.'}
                </p>
                <p>
                  <strong>{lang === 'fr' ? '3. Responsabilité du contenu :' : '3. مسؤولية المحتوى العلمي:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Le contenu scientifique et pédagogique des ouvrages relève de la responsabilité directe et exclusive de l\'auteur ; la plateforme n\'est pas responsable de leur contenu.'
                    : 'محتوى الكتب والمطبوعات مسؤولية مباشرة وكاملة لصاحبه، والمنصة غير مسؤولة عن محتواها العلمي أو الفكري.'}
                </p>
                <p>
                  <strong>{lang === 'fr' ? '4. Répartition financière (80% / 20%) :' : '4. التقاسم المالي (80% / 20%):'}</strong>{' '}
                  {lang === 'fr'
                    ? '80% nets reviennent à l\'enseignant et 20% à la plateforme. L\'enseignant peut soit percevoir ses droits via virement bancaire (RIB), soit encaisser directement 100% des ventes et transférer la part plateforme (20%).'
                    : 'تُوزع العائدات بنسبة 80% صافية للأستاذ و20% للمنصة، مع إمكانية استلام الأستاذ لمستحقاته عبر التحويل البنكي (RIB) أو استقباله لكافة الأموال مباشرة وتحويل نصيب المنصة (20%).'}
                </p>
                <p className="p-2 bg-amber-50/90 border border-amber-200 rounded-lg text-amber-950 font-semibold">
                  <strong>
                    {lang === 'fr'
                      ? '5. Continuité 24h/24 et 7j/7 & Dépôt d\'Archive :'
                      : '5. ضمان استمرارية الخدمة 24/24 و 7/7 وإيداع نسخة الأرشيف:'}
                  </strong>{' '}
                  {lang === 'fr'
                    ? 'Afin de garantir la continuité des services de la plateforme ouverts aux étudiants 24h/24 et 7j/7, l\'enseignant dépose auprès des archives de la plateforme une copie PDF de son ouvrage ainsi que l\'image de couverture en les envoyant à l\'adresse e-mail : fac.en.pdf.maroc@gmail.com.'
                    : 'ضماناً لاستمرار خدمات المنصة مفتوحة في وجه الطلبة 24/24 و 7/7، يودع الأستاذ لدى أرشيف المنصة نسخة PDF من مؤلفه وصورة الغلاف بإرسالها إلى البريد الإلكتروني: fac.en.pdf.maroc@gmail.com.'}
                </p>
                <p>
                  <strong>{lang === 'fr' ? '6. Maintien des accès & Limite technique :' : '6. استمرارية الولوج وحدود المسؤولية التقنية:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'La suppression définitive d\'un titre se fait en coordination avec l\'administration pour préserver les licences actives des étudiants. La plateforme n\'est pas responsable des pannes d\'appareils, de la couverture réseau ou de l\'épuisement du forfait internet.'
                    : 'يتم الحذف النهائي لأي كتاب بالتنسيق مع الإدارة حفاظاً على حقوق الطلبة المقتنين، والمنصة غير مسؤولة عن أعطاب الأجهزة أو سوء تغطية الشبكة أو نفاذ الرصيد.'}
                </p>
                <p>
                  <strong>{lang === 'fr' ? '7. Protection des données (CNDP 09-08) :' : '7. حماية المعطيات الشخصية (CNDP 09-08):'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Vos données personnelles et bancaires (RIB) sont protégées conformément à la loi 09-08 et utilisées exclusivement pour la gestion de votre compte.'
                    : 'تُحفظ معطيات الأستاذ الشخصية والبنكية بسرية تامة طبقاً للقانون رقم 09-08 وتُستعمل حصراً لتسيير حسابه وصرف مستحقاته.'}
                </p>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-stone-300"
                />
                <div className="text-xs text-stone-700 leading-relaxed select-none">
                  <span className="font-bold text-stone-900">
                    {lang === 'fr'
                      ? 'J\'ai lu et j\'accepte l\'intégralité du contrat d\'adhésion enseignant, y compris le dépôt d\'archive PDF + couverture (fac.en.pdf.maroc@gmail.com).'
                      : 'أقرّ بأنني قرأت عقد انضمام الأستاذ بالكامل وأوافق على جميع بنوده، بما في ذلك إيداع نسخة PDF وصورة الغلاف بأرشيف المنصة (fac.en.pdf.maroc@gmail.com).'}
                  </span>
                </div>
              </label>

              <div className="flex items-center justify-end pt-1 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => onOpenTerms ? onOpenTerms('terms_contract') : null}
                  className="text-[11px] font-bold text-amber-700 hover:text-amber-900 underline flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {lang === 'fr'
                      ? 'Ouvrir le contrat complet dans une fenêtre dédiée →'
                      : 'فتح النص الكامل لعقد المنصة في نافذة مستقلة ←'}
                  </span>
                </button>
              </div>
            </div>

            {/* Submit button */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 border border-stone-300 hover:bg-stone-100 text-stone-700 font-semibold rounded-xl text-xs cursor-pointer transition-colors"
              >
                {lang === 'fr' ? 'Annuler' : 'إلغاء'}
              </button>

              <button
                type="submit"
                className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-stone-950 font-black rounded-xl text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Activer Mon Compte Enseignant Gratuitement' : 'تفعيل حساب الأستاذ المجاني فوراً'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
