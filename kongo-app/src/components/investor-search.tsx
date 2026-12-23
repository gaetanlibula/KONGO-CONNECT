import DirectorySearch from '@/components/directory-search';

export default function InvestorSearch({
  sectors,
  country
}: {
  sectors: string[];
  country: string;
}) {
  return (
    <DirectorySearch
      investorsOnly
      mySectors={sectors}
      myCountry={country}
    />
  );
}
