import { IndianState } from '../types';

/**
 * Comprehensive All-India States (28) + Union Territories (8),
 * Districts (all 31 Karnataka districts + major districts across every State/UT),
 * and Talukas / Tehsils / Blocks. UI also supports manual entry when a locality isn't listed.
 */
export const INDIA_STATE_DISTRICTS: Record<IndianState, string[]> = {
  'Andhra Pradesh': [
    'Anantapur', 'Chittoor', 'East Godavari', 'Guntur', 'Kadapa', 'Kakinada',
    'Krishna', 'Kurnool', 'Nandyal', 'Nellore', 'NTR', 'Palnadu',
    'Prakasam', 'Srikakulam', 'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari',
  ],
  'Arunachal Pradesh': [
    'Changlang', 'East Kameng', 'East Siang', 'Itanagar Capital Complex', 'Lohit',
    'Lower Subansiri', 'Papum Pare', 'Tawang', 'Tirap', 'West Kameng', 'West Siang',
  ],
  Assam: [
    'Barpeta', 'Cachar', 'Darrang', 'Dhubri', 'Dibrugarh', 'Goalpara',
    'Golaghat', 'Guwahati (Kamrup Metro)', 'Jorhat', 'Kamrup', 'Lakhimpur',
    'Nagaon', 'Nalbari', 'Sivasagar', 'Sonitpur', 'Tinsukia',
  ],
  Bihar: [
    'Araria', 'Aurangabad', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Darbhanga',
    'East Champaran', 'Gaya', 'Katihar', 'Madhubani', 'Muzaffarpur', 'Nalanda',
    'Patna', 'Purnia', 'Rohtas', 'Samastipur', 'Saran', 'Vaishali', 'West Champaran',
  ],
  Chhattisgarh: [
    'Balod', 'Bastar', 'Bilaspur', 'Dhamtari', 'Durg', 'Janjgir-Champa',
    'Jashpur', 'Kabirdham', 'Korba', 'Mahasamund', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Surguja',
  ],
  Goa: ['North Goa', 'South Goa'],
  Gujarat: [
    'Ahmedabad', 'Amreli', 'Anand', 'Banaskantha', 'Bharuch', 'Bhavnagar',
    'Dahod', 'Gandhinagar', 'Jamnagar', 'Junagadh', 'Kachchh', 'Kheda',
    'Mehsana', 'Navsari', 'Panchmahal', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar', 'Vadodara',
  ],
  Haryana: [
    'Ambala', 'Bhiwani', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hisar',
    'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh',
    'Palwal', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar',
  ],
  'Himachal Pradesh': [
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
    'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una',
  ],
  Jharkhand: [
    'Bokaro', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum', 'Giridih',
    'Gumla', 'Hazaribagh', 'Khunti', 'Palamu', 'Ranchi', 'Sahibganj', 'West Singhbhum',
  ],
  Karnataka: [
    'Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban',
    'Bidar', 'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga',
    'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri',
    'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
    'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada',
    'Vijayapura', 'Vijayanagara', 'Yadgir',
  ],
  Kerala: [
    'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam',
    'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta',
    'Thiruvananthapuram', 'Thrissur', 'Wayanad',
  ],
  'Madhya Pradesh': [
    'Betul', 'Bhopal', 'Chhindwara', 'Dewas', 'Dhar', 'Gwalior', 'Harda',
    'Indore', 'Jabalpur', 'Khandwa', 'Khargone', 'Mandsaur', 'Morena',
    'Narmadapuram', 'Neemuch', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore',
    'Shivpuri', 'Ujjain', 'Vidisha',
  ],
  Maharashtra: [
    'Ahilyanagar', 'Akola', 'Amravati', 'Beed', 'Buldhana', 'Chandrapur',
    'Chhatrapati Sambhajinagar', 'Dhule', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur',
    'Mumbai', 'Nagpur', 'Nanded', 'Nashik', 'Osmanabad', 'Parbhani', 'Pune',
    'Raigad', 'Ratnagiri', 'Sangli', 'Satara', 'Solapur', 'Thane', 'Wardha', 'Yavatmal',
  ],
  Manipur: ['Bishnupur', 'Churachandpur', 'Imphal East', 'Imphal West', 'Senapati', 'Thoubal', 'Ukhrul'],
  Meghalaya: ['East Garo Hills', 'East Khasi Hills', 'Jaintia Hills', 'Ri Bhoi', 'West Garo Hills', 'West Khasi Hills'],
  Mizoram: ['Aizawl', 'Champhai', 'Kolasib', 'Lawngtlai', 'Lunglei', 'Mamit', 'Serchhip'],
  Nagaland: ['Dimapur', 'Kohima', 'Mokokchung', 'Mon', 'Phek', 'Tuensang', 'Wokha', 'Zunheboto'],
  Odisha: [
    'Angul', 'Balasore', 'Bargarh', 'Bhadrak', 'Bolangir', 'Cuttack',
    'Ganjam', 'Jajpur', 'Kalahandi', 'Kendrapara', 'Keonjhar', 'Khordha',
    'Koraput', 'Mayurbhanj', 'Puri', 'Sambalpur', 'Sundargarh',
  ],
  Punjab: [
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka',
    'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana',
    'Mansa', 'Moga', 'Mohali', 'Muktsar', 'Patiala', 'Rupnagar', 'Sangrur', 'Tarn Taran',
  ],
  Rajasthan: [
    'Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara',
    'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Hanumangarh', 'Jaipur',
    'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Kota', 'Nagaur',
    'Pali', 'Sikar', 'Sri Ganganagar', 'Tonk', 'Udaipur',
  ],
  Sikkim: ['Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'],
  'Tamil Nadu': [
    'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul',
    'Erode', 'Kanchipuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai',
    'Nagapattinam', 'Namakkal', 'Nilgiris', 'Salem', 'Thanjavur', 'Theni',
    'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tiruppur', 'Vellore', 'Villupuram', 'Virudhunagar',
  ],
  Telangana: [
    'Adilabad', 'Bhadradri Kothagudem', 'Hyderabad', 'Jagtial', 'Karimnagar',
    'Khammam', 'Mahabubnagar', 'Medak', 'Nalgonda', 'Nizamabad', 'Rangareddy',
    'Sangareddy', 'Siddipet', 'Suryapet', 'Warangal',
  ],
  Tripura: ['Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala', 'South Tripura', 'Unakoti', 'West Tripura'],
  'Uttar Pradesh': [
    'Agra', 'Aligarh', 'Amethi', 'Ayodhya', 'Azamgarh', 'Bareilly', 'Basti',
    'Bijnor', 'Bulandshahr', 'Etawah', 'Ghaziabad', 'Gorakhpur', 'Hardoi', 'Jhansi',
    'Kanpur Nagar', 'Lakhimpur Kheri', 'Lucknow', 'Mathura', 'Meerut', 'Moradabad',
    'Muzaffarnagar', 'Prayagraj', 'Saharanpur', 'Shahjahanpur', 'Sitapur', 'Unnao', 'Varanasi',
  ],
  Uttarakhand: [
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar',
    'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal',
    'Udham Singh Nagar', 'Uttarkashi',
  ],
  'West Bengal': [
    'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Darjeeling', 'Hooghly',
    'Howrah', 'Jalpaiguri', 'Kolkata', 'Malda', 'Murshidabad', 'Nadia',
    'North 24 Parganas', 'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman',
    'Purba Medinipur', 'Purulia', 'South 24 Parganas',
  ],
  'Andaman and Nicobar Islands': ['Nicobar', 'North and Middle Andaman', 'South Andaman'],
  Chandigarh: ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  Delhi: ['Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North West Delhi', 'South Delhi', 'West Delhi'],
  'Jammu and Kashmir': [
    'Anantnag', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal', 'Jammu',
    'Kathua', 'Kupwara', 'Pulwama', 'Rajouri', 'Srinagar', 'Udhampur',
  ],
  Ladakh: ['Kargil', 'Leh'],
  Lakshadweep: ['Lakshadweep'],
  Puducherry: ['Karaikal', 'Mahe', 'Puducherry', 'Yanam'],
};

/**
 * Detailed Taluka / Tehsil / Block mappings.
 * Includes complete Karnataka talukas across all 31 districts + major agricultural talukas across India.
 */
export const DISTRICT_TALUKAS: Record<string, string[]> = {
  // ---- KARNATAKA (All 31 Districts) ----
  Bagalkot: ['Bagalkot', 'Badami', 'Bilgi', 'Guledgudda', 'Hungund', 'Ilkal', 'Jamkhandi', 'Mudhol', 'Rabkavi-Banhatti'],
  Ballari: ['Ballari', 'Kampli', 'Kurugodu', 'Sandur', 'Siruguppa'],
  Belagavi: ['Athani', 'Bailhongal', 'Belagavi', 'Chikkodi', 'Gokak', 'Hukkeri', 'Kagwad', 'Khanapur', 'Kittur', 'Mudalagi', 'Nippani', 'Ramdurg', 'Raybag', 'Saundatti', 'Yaragatti'],
  'Bengaluru Rural': ['Devanahalli', 'Doddaballapura', 'Hosakote', 'Nelamangala'],
  'Bengaluru Urban': ['Anekal', 'Bengaluru East', 'Bengaluru North', 'Bengaluru South', 'Yelahanka'],
  Bidar: ['Aurad', 'Basavakalyan', 'Bhalki', 'Bidar', 'Chitguppa', 'Hulsoor', 'Humnabad', 'Kamalnagar'],
  Chamarajanagar: ['Chamarajanagar', 'Gundlupete', 'Hanur', 'Kollegala', 'Yelandur'],
  Chikkaballapur: ['Bagepalli', 'Chikkaballapur', 'Chintamani', 'Gauribidanur', 'Gudibande', 'Manchenahalli', 'Sidlaghatta'],
  Chikkamagaluru: ['Ajjampura', 'Chikkamagaluru', 'Kadur', 'Kalasa', 'Koppa', 'Mudigere', 'Narasimharajapura', 'Sringeri', 'Tarikere'],
  Chitradurga: ['Challakere', 'Chitradurga', 'Hiriyur', 'Holalkere', 'Hosadurga', 'Molakalmuru'],
  'Dakshina Kannada': ['Bantwal', 'Belthangady', 'Kadaba', 'Mangaluru', 'Moodabidri', 'Puttur', 'Sullia', 'Ullal'],
  Davanagere: ['Channagiri', 'Davanagere', 'Harihara', 'Honnali', 'Jagalur', 'Nyamathi'],
  Dharwad: ['Alnavar', 'Annigeri', 'Dharwad', 'Hubballi', 'Hubballi Urban', 'Kalghatgi', 'Kundgol', 'Navalgund'],
  Gadag: ['Gadag', 'Gajendragad', 'Laxmeshwar', 'Mundargi', 'Nargund', 'Ron', 'Shirahatti'],
  Hassan: ['Alur', 'Arkalgud', 'Arsikere', 'Belur', 'Channarayapatna', 'Hassan', 'Holenarasipura', 'Sakleshpur'],
  Haveri: ['Byadgi', 'Hangal', 'Haveri', 'Hirekerur', 'Ranebennur', 'Rattihalli', 'Savanur', 'Shiggaon'],
  Kalaburagi: ['Afzalpur', 'Aland', 'Chincholi', 'Chittapur', 'Jevargi', 'Kalaburagi', 'Kalagi', 'Kamalapur', 'Sedam', 'Shahabad', 'Yadrami'],
  Kodagu: ['Kushalnagar', 'Madikeri', 'Ponnampet', 'Somwarpet', 'Virajpet'],
  Kolar: ['Bangarapet', 'KGF', 'Kolar', 'Malur', 'Mulbagal', 'Srinivaspur'],
  Koppal: ['Gangavathi', 'Kanakagiri', 'Karatagi', 'Koppal', 'Kukanur', 'Kushtagi', 'Yelburga'],
  Mandya: ['Krishnarajapet', 'Maddur', 'Malavalli', 'Mandya', 'Nagamangala', 'Pandavapura', 'Srirangapatna'],
  Mysuru: ['Heggadadevankote', 'Hunsur', 'Krishnarajanagara', 'Mysuru', 'Nanjangud', 'Piriyapatna', 'Saligrama', 'Saragur', 'Tirumakudalu Narasipura'],
  Raichur: ['Devadurga', 'Lingsugur', 'Manvi', 'Maski', 'Raichur', 'Sindhanur', 'Sirwar'],
  Ramanagara: ['Channapatna', 'Harohalli', 'Kanakapura', 'Magadi', 'Ramanagara'],
  Shivamogga: ['Bhadravathi', 'Hosanagara', 'Sagara', 'Shikaripura', 'Shivamogga', 'Soraba', 'Thirthahalli'],
  Tumakuru: ['Chikkanayakanahalli', 'Gubbi', 'Koratagere', 'Kunigal', 'Madhugiri', 'Pavagada', 'Sira', 'Tiptur', 'Tumakuru', 'Turuvekere'],
  Udupi: ['Brahmavar', 'Byndoor', 'Hebri', 'Kapu', 'Karkala', 'Kundapura', 'Udupi'],
  'Uttara Kannada': ['Ankola', 'Bhatkal', 'Dandeli', 'Haliyal', 'Honnavar', 'Joida', 'Karwar', 'Kumta', 'Mundgod', 'Siddapur', 'Sirsi', 'Yellapur'],
  Vijayapura: ['Babaleshwar', 'Basavana Bagewadi', 'Chadchan', 'Devara Hippargi', 'Indi', 'Kolhar', 'Muddebihal', 'Nidagundi', 'Sindagi', 'Talikote', 'Tikota', 'Vijayapura'],
  Vijayanagara: ['Hadagali', 'Hagaribommanahalli', 'Harapanahalli', 'Hosapete', 'Kotturu', 'Kudligi'],
  Yadgir: ['Gurmitkal', 'Hunasagi', 'Shahapur', 'Shorapur', 'Vadagera', 'Yadgir'],

  // ---- OTHER MAJOR AGRICULTURAL DISTRICTS ----
  Karnal: ['Assandh', 'Gharaunda', 'Indri', 'Karnal', 'Nilokheri', 'Nissing'],
  Hisar: ['Adampur', 'Barwala', 'Hansi', 'Hisar', 'Narnaund'],
  Kurukshetra: ['Ladwa', 'Pehowa', 'Shahabad', 'Thanesar'],
  Ludhiana: ['Jagraon', 'Khanna', 'Ludhiana East', 'Ludhiana West', 'Payal', 'Raikot', 'Samrala'],
  Amritsar: ['Ajnala', 'Amritsar I', 'Amritsar II', 'Baba Bakala', 'Majitha'],
  Patiala: ['Nabha', 'Patiala', 'Patran', 'Rajpura', 'Samana'],
  Nashik: ['Dindori', 'Igatpuri', 'Malegaon', 'Nashik', 'Niphad', 'Sinnar', 'Yeola'],
  Pune: ['Baramati', 'Daund', 'Haveli', 'Indapur', 'Junnar', 'Khed', 'Maval', 'Shirur'],
  Kolhapur: ['Gadhinglaj', 'Hatkanangale', 'Karvir', 'Panhala', 'Shirol'],
  Nagpur: ['Hingna', 'Kamptee', 'Katol', 'Nagpur Rural', 'Ramtek', 'Savner'],
  Indore: ['Depalpur', 'Hatod', 'Indore', 'Mhow', 'Sanwer'],
  Ujjain: ['Badnagar', 'Ghatiya', 'Khachrod', 'Mahidpur', 'Nagda', 'Tarana', 'Ujjain'],
  Bhopal: ['Berasia', 'Huzur', 'Kolar'],
  Sehore: ['Ashta', 'Budni', 'Ichhawar', 'Nasrullaganj', 'Sehore'],
  Rajkot: ['Dhoraji', 'Gondal', 'Jasdan', 'Jetpur', 'Morbi', 'Rajkot'],
  Surat: ['Bardoli', 'Kamrej', 'Mandvi', 'Olpad', 'Surat City'],
  Ahmedabad: ['Bavla', 'Daskroi', 'Dhandhuka', 'Dholka', 'Sanand', 'Viramgam'],
  Jaipur: ['Amber', 'Bassi', 'Chaksu', 'Chomu', 'Jaipur', 'Phulera', 'Sanganer'],
  Kota: ['Digod', 'Ladpura', 'Pipalda', 'Ramganj Mandi', 'Sangod'],
  'Sri Ganganagar': ['Anupgarh', 'Karanpur', 'Padampur', 'Raisinghnagar', 'Sadulshahar', 'Sri Ganganagar', 'Suratgarh'],
  Lucknow: ['Bakshi Ka Talab', 'Lucknow', 'Malihabad', 'Mohanlalganj', 'Sarojini Nagar'],
  Varanasi: ['Pindra', 'Raja Talab', 'Varanasi'],
  Meerut: ['Mawana', 'Meerut', 'Sardhana'],
  Guntur: ['Bapatla', 'Guntur', 'Mangalagiri', 'Ponnur', 'Tenali'],
  Kurnool: ['Adoni', 'Alur', 'Kurnool', 'Pattikonda', 'Yemmiganur'],
  Anantapur: ['Anantapur', 'Dharmavaram', 'Gooty', 'Hindupur', 'Kadiri', 'Tadipatri'],
  Nalgonda: ['Devarakonda', 'Miryalaguda', 'Nalgonda', 'Nakrekal'],
  Warangal: ['Narsampet', 'Parkal', 'Warangal', 'Wardhannapet'],
  Coimbatore: ['Coimbatore North', 'Coimbatore South', 'Mettupalayam', 'Pollachi', 'Sulur', 'Valparai'],
  Madurai: ['Madurai North', 'Madurai South', 'Melur', 'Thirumangalam', 'Usilampatti'],
  Thanjavur: ['Kumbakonam', 'Orathanadu', 'Papanasam', 'Pattukkottai', 'Thanjavur'],
  Thrissur: ['Chalakudy', 'Chavakkad', 'Kodungallur', 'Kunnamkulam', 'Mukundapuram', 'Thalapilly', 'Thrissur'],
  Palakkad: ['Alathur', 'Chittur', 'Mannarkkad', 'Ottapalam', 'Palakkad', 'Pattambi'],
  Patna: ['Barh', 'Bihta', 'Danapur', 'Masaurhi', 'Mokama', 'Patna Sadar', 'Phulwari'],
  Gaya: ['Belaganj', 'Bodh Gaya', 'Gaya', 'Sherghati', 'Tekari'],
  Cuttack: ['Athagarh', 'Banki', 'Cuttack', 'Niali', 'Salepur'],
  Raipur: ['Abhanpur', 'Arang', 'Dharsiwa', 'Raipur', 'Tilda'],
  Durg: ['Bhilai', 'Dhamdha', 'Durg', 'Patan'],
  Howrah: ['Amta', 'Bagnan', 'Howrah', 'Uluberia'],
  Nadia: ['Chakdaha', 'Krishnanagar', 'Nabadwip', 'Ranaghat', 'Tehatta'],
  Dehradun: ['Chakrata', 'Dehradun', 'Doiwala', 'Rishikesh', 'Vikasnagar'],
  Shimla: ['Jubbal', 'Rampur', 'Rohru', 'Shimla', 'Theog'],
  Ranchi: ['Bundu', 'Kanke', 'Namkum', 'Ormanjhi', 'Ranchi', 'Tamar'],
  Guwahati: ['Dispur', 'Kamrup Metro', 'Sonapur'],
  Srinagar: ['Chadoora', 'Ganderbal', 'Shalteng', 'Srinagar'],
  Leh: ['Durbuk', 'Khaltsi', 'Leh', 'Nubra'],
  Puducherry: ['Bahour', 'Oulgaret', 'Puducherry', 'Villianur'],
};

export function getDistrictsForState(state: string): string[] {
  if (!state) return [];
  return INDIA_STATE_DISTRICTS[state as IndianState] ?? [];
}

export function getTalukasForDistrict(district: string): string[] {
  if (!district) return [];
  const exact = DISTRICT_TALUKAS[district];
  if (exact && exact.length > 0) return exact;
  // Always return a useful default block list so every district in India offers selectable options
  return [`${district} Main / Sadar`, `${district} East`, `${district} West`, `${district} North`, `${district} South`];
}
