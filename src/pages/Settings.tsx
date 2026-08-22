import React from 'react';
import { 
  User, 
  Palette, 
  Sliders, 
  Camera, 
  Lock, 
  CheckCircle, 
  Circle, 
  Moon, 
  Sun,
  Bell,
  Accessibility,
  Info,
  RotateCcw,
  Save,
  CheckCircle2
} from 'lucide-react';
import { cn } from '@/src/lib/utils';
import { currentUser } from '@/src/lib/session';
import { getSavedPalette, getSavedMode, applyTheme, PALETTES } from '../lib/theme';

export default function Settings() {
  const [activeTab, setActiveTab] = React.useState('Account');
  const [currentPalette, setCurrentPalette] = React.useState(getSavedPalette());
  const [currentMode, setCurrentMode] = React.useState(getSavedMode());
  const [isSaved, setIsSaved] = React.useState(false);
  const user = currentUser;

  React.useEffect(() => {
    const handleThemeChange = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail) {
        if (customEvent.detail.mode) {
          setCurrentMode(customEvent.detail.mode);
        }
        if (customEvent.detail.palette) {
          setCurrentPalette(customEvent.detail.palette);
        }
      }
    };
    window.addEventListener('theme_changed', handleThemeChange);
    return () => window.removeEventListener('theme_changed', handleThemeChange);
  }, []);

  const handleToggleMode = () => {
    const nextMode = currentMode === 'light' ? 'dark' : 'light';
    setCurrentMode(nextMode);
    applyTheme(currentPalette, nextMode);
  };

  const handleSelectPalette = (selected: typeof PALETTES[0]) => {
    setCurrentPalette(selected);
    applyTheme(selected, currentMode);
  };

  const handleResetToDefaults = () => {
    setCurrentMode('light');
    setCurrentPalette(PALETTES[0]);
    applyTheme(PALETTES[0], 'light');
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleSaveChanges = () => {
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const displayName = user?.displayName || 'Alex Rivera';
  const firstName = displayName.split(' ')[0] || 'Alex';
  const lastName = displayName.split(' ').slice(1).join(' ') || 'Rivera';
  const email = user?.email || 'alex.rivera@enterprise-suite.com';
  const avatar = user?.photoURL || 'https://lh3.googleusercontent.com/aida-public/AB6AXuBeH3gigh1NKWpCf_Xjz8tJtY7EysuU27dsZRZh9AhRILN3G_v3YfkhN_UwdsyXjLCXGYMahCTjHg671mknwrH7MQ_5Gw5uMWxGeYi1oNj26LOw18y1K1LdKWtcSGdqHfO7OT7AMUrQ0AIbfezWKdfSK0VL4ETrjRuqL58UBnNhF0w3qfRw2U4bBNRyQ92VseMHh-kAO4RkNi227YPqngh56wBqjc2xz94BjdeHEAsVONAgTtGSNGEuOeNF4WYcmhVA1N9ACK_IgQZD';

  return (
    <div className="space-y-10">
      <div className="border-b border-outline-variant">
        <div className="flex gap-10">
          {[
            { id: 'Account', icon: User },
            { id: 'Theme', icon: Palette },
            { id: 'User Preferences', icon: Sliders },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "pb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-widest transition-all relative",
                activeTab === tab.id
                  ? "text-primary after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-0.5 after:bg-primary"
                  : "text-on-surface-variant hover:text-primary"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.id}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter">
        <div className="lg:col-span-8 space-y-gutter">
          <section className="bento-card">
            <h2 className="text-2xl font-bold text-on-surface mb-2">Account Profile</h2>
            <p className="text-on-surface-variant text-sm font-medium mb-8">Manage your personal information and how it appears across the workspace.</p>
            
            <div className="flex flex-col md:flex-row gap-10">
              <div className="flex flex-col items-center gap-4">
                <div className="relative group">
                  <img 
                    src={avatar} 
                    alt="Profile" 
                    className="w-32 h-32 rounded-full border-4 border-surface-container-high object-cover shadow-soft"
                    referrerPolicy="no-referrer"
                  />
                  <button className="absolute bottom-0 right-0 bg-primary text-white p-2 rounded-full shadow-overlay hover:scale-110 transition-all border-4 border-white">
                    <Camera className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest text-center">JPG, GIF or PNG. Max size 2MB</p>
              </div>

              <div className="flex-1 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">First Name</label>
                    <input 
                      type="text" 
                      defaultValue={firstName} 
                      className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Last Name</label>
                    <input 
                      type="text" 
                      defaultValue={lastName} 
                      className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all" 
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Email Address</label>
                  <input 
                    type="email" 
                    defaultValue={email}
                    className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all font-mono" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Professional Bio</label>
                  <textarea 
                    rows={3} 
                    defaultValue="Senior Administrator for the Global Infrastructure division. Focused on precision and performance."
                    className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all resize-none" 
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="bento-card">
            <div className="flex items-center gap-3 mb-6">
              <Lock className="w-5 h-5 text-primary" />
              <h2 className="text-xl font-bold text-on-surface">Password & Security</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Current Password</label>
                  <input 
                    type="password" 
                    placeholder="••••••••••••"
                    className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">New Password</label>
                  <input 
                    type="password" 
                    placeholder="••••••••••••"
                    className="w-full px-4 py-2.5 bg-surface border border-outline-variant rounded-lg text-sm font-medium focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none transition-all" 
                  />
                </div>
              </div>
              <div className="bg-surface-container-low rounded-xl p-6 border border-outline-variant/30">
                <h4 className="text-xs font-bold text-on-surface mb-3 uppercase tracking-widest">Password Requirements:</h4>
                <ul className="space-y-3">
                  {[
                    { text: 'Minimum 12 characters', checked: true },
                    { text: 'At least one special character', checked: true },
                    { text: 'At least one uppercase letter', checked: false },
                    { text: 'Avoid common words', checked: false },
                  ].map((req, k) => (
                    <li key={k} className="flex items-center gap-3 text-xs font-bold font-medium">
                      {req.checked ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <Circle className="w-4 h-4 text-on-surface-variant/30" />}
                      <span className={req.checked ? "text-on-surface" : "text-on-surface-variant/60"}>{req.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-8 flex justify-end gap-4 border-t border-outline-variant/30 pt-6">
              <button className="px-6 py-2.5 rounded-lg border border-outline-variant text-xs font-bold uppercase tracking-widest text-on-surface hover:bg-surface-container-high transition-all">Cancel</button>
              <button className="px-6 py-2.5 rounded-lg bg-primary text-white text-xs font-bold uppercase tracking-widest hover:brightness-110 active:scale-95 shadow-soft transition-all">Update Password</button>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-4 space-y-gutter">
          <section className="bento-card">
            <div className="flex items-center gap-3 mb-6">
              <Sun className="w-5 h-5 text-primary" />
              <h3 className="text-lg font-bold text-on-surface">Appearance</h3>
            </div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest mb-6 leading-relaxed">Switch between light and dark modes to suit your work environment.</p>
            
            <div className="flex items-center justify-between p-4 bg-surface-container rounded-xl border border-outline-variant/50">
              <div className="flex flex-col">
                <span className="text-sm font-bold text-on-surface">
                  {currentMode === 'light' ? 'Light Mode' : 'Dark Mode'}
                </span>
                <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                  {currentMode === 'light' ? 'Standard warm theme' : 'High contrast charcoal theme'}
                </span>
              </div>
              <button 
                onClick={handleToggleMode}
                className={cn(
                  "w-12 h-6 rounded-full relative transition-all shadow-inner cursor-pointer",
                  currentMode === 'light' ? "bg-primary" : "bg-neutral-600"
                )}
              >
                <span 
                  className={cn(
                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm",
                    currentMode === 'light' ? "left-1" : "right-1"
                  )} 
                />
              </button>
            </div>

            <div className="mt-8 pt-8 border-t border-outline-variant/50">
              <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest block mb-4">Color Palette</label>
              <div className="grid grid-cols-7 gap-2">
                {PALETTES.map((palette) => (
                  <button 
                    key={palette.id} 
                    onClick={() => handleSelectPalette(palette)}
                    className={cn(
                      "aspect-square rounded-full shadow-inner ring-offset-2 transition-all cursor-pointer relative",
                      currentPalette.id === palette.id ? "ring-2 ring-primary scale-110" : "hover:scale-105"
                    )}
                    style={{ backgroundColor: palette.hex }}
                    title={palette.name}
                  >
                    {currentPalette.id === palette.id && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <CheckCircle className="w-4 h-4 text-white drop-shadow-md" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="bento-card">
            <div className="flex items-center gap-3 mb-6">
              <Bell className="w-5 h-5 text-primary" />
              <h3 className="text-lg font-bold text-on-surface">Notifications</h3>
            </div>
            <div className="space-y-4">
              {[
                { label: 'Email Digests', checked: true },
                { label: 'Real-time Alerts', checked: true },
                { label: 'Activity Reports', checked: false },
              ].map((notif, k) => (
                <label key={k} className="flex items-center justify-between group cursor-pointer">
                  <span className="text-sm font-bold text-on-surface group-hover:text-primary transition-colors">{notif.label}</span>
                  <input 
                    type="checkbox" 
                    defaultChecked={notif.checked}
                    className="w-5 h-5 rounded border-outline-variant text-primary focus:ring-primary/20 cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </section>

          <section className="bento-card">
            <div className="flex items-center gap-3 mb-6">
              <Accessibility className="w-5 h-5 text-primary" />
              <h3 className="text-lg font-bold text-on-surface">Accessibility</h3>
            </div>
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Font Scaling</label>
                <div className="relative">
                  <select className="w-full px-4 py-3 bg-surface border border-outline-variant rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all appearance-none cursor-pointer">
                    <option>Standard (100%)</option>
                    <option>Large (110%)</option>
                  </select>
                  <Sliders className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant pointer-events-none" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Motion Effects</label>
                <div className="relative">
                  <select className="w-full px-4 py-3 bg-surface border border-outline-variant rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-primary/10 transition-all appearance-none cursor-pointer">
                    <option>Full Motion</option>
                    <option>Reduced Motion</option>
                  </select>
                  <RotateCcw className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant pointer-events-none" />
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-12 flex flex-col sm:flex-row items-center justify-between bg-surface-container-low border border-outline-variant rounded-2xl p-8 shadow-soft gap-4">
        <div className="flex items-center gap-4">
          <Info className="text-primary w-5 h-5" />
          <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            {isSaved ? "Configuration update synced in real-time!" : "Last saved: Today at 09:42 AM"}
          </p>
        </div>
        <div className="flex gap-4">
          <button 
            onClick={handleResetToDefaults}
            className="px-8 py-3 rounded-xl border border-outline text-xs font-bold uppercase tracking-widest text-on-surface bg-white hover:bg-surface-container-high transition-all cursor-pointer"
          >
            Reset to Defaults
          </button>
          <button 
            onClick={handleSaveChanges}
            className="px-8 py-3 rounded-xl bg-primary text-white text-xs font-bold uppercase tracking-widest shadow-lg hover:brightness-110 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
          >
            {isSaved ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-white" />
                Saved!
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
