export type Destination = 'today' | 'treatment' | 'box' | 'team' | 'inbox' | 'account' | 'history';
export type Navigate = (destination: Destination) => void;
