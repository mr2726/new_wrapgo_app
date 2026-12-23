import React from 'react';
import {AppState} from 'react-native';
import {getMyVehicle} from '../components/service/service';

const WRAP_REFRESH_INTERVAL_MS = 15000;

export function useContractVehicle(driver) {
    const email = driver?.email;
    const inviteCode = driver?.carid;
    const key = email ? `${email}:${inviteCode || ''}` : null;
    const [state, setState] = React.useState({key, vehicle: null});

    React.useEffect(() => {
        if (!key) return undefined;
        let active = true;
        let request = 0;

        const load = async () => {
            const current = ++request;
            try {
                const vehicle = await getMyVehicle(email, inviteCode);
                if (active && current === request) setState({key, vehicle});
            } catch (error) {
                if (active && current === request) console.warn('[ContractVehicle] Could not refresh wrap status:', error);
            }
        };

        setState({key, vehicle: null});
        load();
        const timer = setInterval(load, WRAP_REFRESH_INTERVAL_MS);
        const subscription = AppState.addEventListener('change', (next) => {
            if (next === 'active') load();
        });
        return () => {
            active = false;
            clearInterval(timer);
            subscription.remove();
        };
    }, [key, email, inviteCode]);

    return state.key === key ? state.vehicle : null;
}
