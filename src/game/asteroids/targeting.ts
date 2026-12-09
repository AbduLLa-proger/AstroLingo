interface AsteroidThreat {
  id: number;
  y: number;
  timeToImpact: number;
}

const compareThreats = (first: AsteroidThreat, second: AsteroidThreat) =>
  first.timeToImpact - second.timeToImpact || second.y - first.y || first.id - second.id;

export const selectPriorityTarget = <T extends AsteroidThreat>(threats: readonly T[]) =>
  threats.reduce<T | undefined>(
    (priority, threat) => !priority || compareThreats(threat, priority) < 0 ? threat : priority,
    undefined,
  );
