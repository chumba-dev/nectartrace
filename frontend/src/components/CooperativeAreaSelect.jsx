import { useQuery } from '@tanstack/react-query';
import { cooperativesApi } from '../lib/api';

const inputClass =
  'w-full rounded-md border border-dust/20 bg-obsidian px-4 py-3 text-ivory transition-colors focus:border-beeswax focus:outline-none';
const labelClass = 'mb-2 block text-sm text-dust';

export default function CooperativeAreaSelect({
  id,
  value,
  onChange,
  required = false,
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['cooperative-areas'],
    queryFn: async () => (await cooperativesApi.areas()).data.data,
  });

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        Ward / sub-county{required ? ' *' : ''}
      </label>
      <select
        id={id}
        name="ward"
        value={value}
        onChange={onChange}
        className={inputClass}
        required={required}
        disabled={isLoading || Boolean(error)}
      >
        <option value="">
          {isLoading ? 'Loading locations...' : 'Select a ward / sub-county'}
        </option>
        {(data || []).map(({ ward, subCounty }) => (
          <option key={`${ward}-${subCounty}`} value={ward}>
            {ward} ({subCounty})
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          Could not load locations: {error.message}
        </p>
      )}
    </div>
  );
}
