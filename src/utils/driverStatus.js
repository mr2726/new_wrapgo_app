export const DRIVER_STATUS = {
    IN_PROGRESS: 'In Progress',
    ACTIVE: 'Active',
    REJECTED: 'Rejected',
};

const normalizeStatus = (status) => String(status || '').trim().toLowerCase();

export const isDriverVerificationPending = (status) => {
    return normalizeStatus(status) === 'in progress';
};

export const isDriverVerificationRejected = (status) => normalizeStatus(status) === 'rejected';
