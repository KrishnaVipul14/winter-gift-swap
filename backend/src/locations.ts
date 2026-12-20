// State and union territory names used for private, self-reported campus location.
export const indianStates = [
  "Andaman and Nicobar Islands",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Ladakh",
  "Lakshadweep",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Puducherry",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal"
] as const;

export function suggestedCollege(domain: string): string | undefined {
  const colleges: Record<string, string> = {
    'bitmesra.ac.in': 'Birla Institute of Technology',
    'iitd.ac.in': 'Indian Institute of Technology Delhi',
    'iitb.ac.in': 'Indian Institute of Technology Bombay',
    'iitm.ac.in': 'Indian Institute of Technology Madras',
    'iitk.ac.in': 'Indian Institute of Technology Kanpur',
    'iitkgp.ac.in': 'Indian Institute of Technology Kharagpur',
    'bits-pilani.ac.in': 'Birla Institute of Technology and Science',
  };
  return colleges[domain.toLowerCase()];
}
