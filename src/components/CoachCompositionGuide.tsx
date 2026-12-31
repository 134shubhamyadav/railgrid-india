import React from 'react';
import { Layers, Utensils } from 'lucide-react';
import type { TrainRecord } from '../types/railway';

export interface CoachGuideProfile {
  rakeArchitecture: string;
  typicalComposition: string[];
  cateringNote: string;
  arpWindow: string;
}

const CLASS_DESCRIPTIONS: Record<string, string> = {
  '1A': 'First AC (Private cabins/coupes)',
  '2A': 'AC 2-Tier (2-bay + side berths)',
  '3A': 'AC 3-Tier (3-bay + side berths)',
  '3E': 'AC 3-Tier Economy (Higher capacity LHB)',
  EC: 'Executive Chair Car (2×2 reclining)',
  EA: 'Anubhuti Executive Vistadome',
  CC: 'AC Chair Car (3×2 seating)',
  SL: 'Sleeper Class (Non-AC 3-tier)',
  '2S': 'Second Sitting (Reserved/Unreserved)',
  GN: 'General Unreserved (UTS / Walk-in)',
  FC: 'First Class (Suburban / Heritage)'
};

export function deriveCoachCompositionProfile(train: TrainRecord): CoachGuideProfile {
  const typeLower = (train.train_type || '').toLowerCase();
  const classes = train.classes || [];

  if (typeLower.includes('vande bharat sleeper')) {
    return {
      rakeArchitecture: '16-Coach Semi-High-Speed Distributed EMU Sleeper Trainset',
      typicalComposition: ['11 × AC 3-Tier (3A)', '4 × AC 2-Tier (2A)', '1 × First AC (1A)'],
      cateringNote: 'Hot pantry galley & onboard catering included on long overnight corridors.',
      arpWindow: '60 Days Advance Reservation Period (ARP) · No Tatkal waitlisting on launch rakes'
    };
  }

  if (typeLower.includes('vande bharat')) {
    return {
      rakeArchitecture: '8 / 16 / 20-Coach Semi-High-Speed EMU Chair Car Trainset',
      typicalComposition: ['Executive Chair Car (EC)', 'AC Chair Car (CC)', 'Revolving 180° EC seats'],
      cateringNote: 'Optional pre-paid breakfast/meals (no-food opt-out available at IRCTC checkout).',
      arpWindow: '60 Days ARP · Automated sliding doors & bio-vacuum toilets'
    };
  }

  if (typeLower.includes('namo bharat')) {
    return {
      rakeArchitecture: '12-Coach Air-Conditioned Rapid Rail Intercity EMU',
      typicalComposition: ['100% AC Chair / Intercity EMU', 'High-acceleration twin cab'],
      cateringNote: 'Regional intercity commuter service; onboard pantry generally excluded.',
      arpWindow: 'Same-day / short-horizon intercity ticketing'
    };
  }

  if (typeLower.includes('amrit bharat')) {
    return {
      rakeArchitecture: '22-Coach Push-Pull LHB Non-AC Express (Twin WAP-5 Locomotives)',
      typicalComposition: ['12 × Sleeper (SL)', '8 × General Unreserved (GN)', '2 × Luggage/Guard (SLR)'],
      cateringNote: 'Dedicated pantry car & modular bio-toilets; jerk-free semi-permanent couplers.',
      arpWindow: '60 Days ARP for SL · Walk-in UTS for GN coaches'
    };
  }

  if (typeLower.includes('rajdhani')) {
    return {
      rakeArchitecture: '20–22 Coach High-Speed All-AC LHB Rake (EOG / HOG)',
      typicalComposition: ['1A First AC', '2A AC 2-Tier', '3A AC 3-Tier', 'Hot Pantry Car'],
      cateringNote: 'Mandatory or optional Rajdhani dining service included in base fare.',
      arpWindow: '60 Days ARP · Flexi-Fare applicable in 2A/3A (capped)'
    };
  }

  if (typeLower.includes('shatabdi') || typeLower.includes('jan shatabdi')) {
    const isJan = typeLower.includes('jan');
    return {
      rakeArchitecture: isJan
        ? 'LHB Day-Run Sitting Express Rake'
        : 'All-AC High-Speed LHB Day Chair Car Rake',
      typicalComposition: isJan
        ? ['AC Chair Car (CC)', 'Second Sitting (2S)']
        : ['Executive / Anubhuti (EC/EA)', 'AC Chair Car (CC)', 'EOG Pantry'],
      cateringNote: isJan
        ? 'Onboard pantry / station vending available depending on zone.'
        : 'Full Shatabdi meal service included unless opted out.',
      arpWindow: '60 Days ARP · Day-return intercity corridor'
    };
  }

  if (train.service_type === 'LOCAL_SUBURBAN' || typeLower.includes('memu') || typeLower.includes('suburban')) {
    return {
      rakeArchitecture: '9 / 12 / 15-Coach Broad-Gauge EMU / MEMU Commuter Rake',
      typicalComposition: ['Second Class Unreserved (GN/2S)', 'Ladies & Divyangjan bays', 'First Class (FC) on Metro EMUs'],
      cateringNote: 'Urban commuter rail; no pantry service.',
      arpWindow: 'Unreserved UTS / UTS Mobile / Season Pass (no seat reservation)'
    };
  }

  return {
    rakeArchitecture: 'Standard Mainline LHB / ICF Express Rake (18–22 Coaches)',
    typicalComposition:
      classes.length > 0
        ? classes.map((c) => `${c}${CLASS_DESCRIPTIONS[c] ? ` (${CLASS_DESCRIPTIONS[c].split(' (')[0]})` : ''}`)
        : ['Sleeper (SL)', 'AC 3-Tier (3A / 3E)', 'AC 2-Tier (2A)', 'General (GN)'],
    cateringNote:
      train.total_travel_mins && train.total_travel_mins > 480
        ? 'Typically carries a pantry car or e-catering station delivery along major junctions.'
        : 'Station refreshment / e-catering available at major scheduled halts.',
    arpWindow: '60 Days ARP (General) · Tatkal opens D-1 (10:00 IST AC / 11:00 IST Non-AC)'
  };
}

export const CoachCompositionGuide: React.FC<{ train: TrainRecord }> = ({ train }) => {
  const profile = deriveCoachCompositionProfile(train);

  return (
    <div className="rounded-xl bg-black/35 border border-white/[0.09] p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-medium text-[#f5f3ef]">
          <Layers className="w-3.5 h-3.5 text-[#e3c28d]" />
          <span>Rake Architecture &amp; Coach Guide</span>
        </div>
        <span className="font-mono text-[11px] text-[#e3c28d]">{train.train_type}</span>
      </div>

      <div className="text-[#f5f3ef]/85 font-medium">{profile.rakeArchitecture}</div>

      <div className="flex flex-wrap gap-1.5">
        {profile.typicalComposition.map((item) => (
          <span
            key={item}
            className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.10] font-mono text-[11px] text-[#f5f3ef]/80"
          >
            {item}
          </span>
        ))}
      </div>

      <div className="pt-2 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#f5f3ef]/58">
        <span className="inline-flex items-center gap-1.5">
          <Utensils className="w-3 h-3 text-[#e3c28d] shrink-0" />
          <span>{profile.cateringNote}</span>
        </span>
        <span className="font-mono text-[#f5f3ef]/70 shrink-0">{profile.arpWindow}</span>
      </div>
    </div>
  );
};
