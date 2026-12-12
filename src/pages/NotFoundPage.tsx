import React from 'react';
import { useI18n } from '../context/I18nContext';
import { ErrorPage } from './ErrorPage';

export const NotFoundPage: React.FC<{ isProfileNotFound?: boolean }> = ({
  isProfileNotFound = false,
}) => {
  const { t } = useI18n();

  return (
    <ErrorPage
      statusCode="404"
      customTitle={isProfileNotFound ? t.publicProfile.notFoundTitle : undefined}
      customDescription={isProfileNotFound ? t.publicProfile.notFoundDescription : undefined}
    />
  );
};
