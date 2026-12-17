interface Props<T extends string> {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}

export default function Tabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  return (
    <div className="flex gap-2 mb-6 flex-wrap">
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={active === id}
          onClick={() => onChange(id)}
          className={`px-4 py-2 rounded-md text-sm ${
            active === id ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
