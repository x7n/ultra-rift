async function fetchConfig(endpoint, config) {
  const response = await fetch(endpoint, config && {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export const fetchMaps = config => fetchConfig('/api/maps', config);
export const fetchEquipment = config => fetchConfig('/api/equipment', config);
