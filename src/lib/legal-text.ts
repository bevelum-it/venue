// Draft wording. A lawyer has not reviewed it; see docs/legal-open-questions.md.
export type LegalDoc = "terms" | "privacy" | "refund";
type Section = { heading: string; body: string };
type Page = { title: string; sections: Section[] };

export const LEGAL: Record<LegalDoc, { en: Page; bn: Page }> = {
  terms: {
    en: {
      title: "Terms of use",
      sections: [
        { heading: "Who we are", body: "VenueFlow is run by Bevelum IT. It lists convention halls in Bangladesh and passes booking requests to them. Each hall, not VenueFlow, provides the venue and its services." },
        { heading: "Booking requests", body: "A request is not a booking. A date is yours only when the hall confirms it or places it on hold. A hold ends at the time the hall sets if it is not confirmed." },
        { heading: "Prices", body: "Prices shown are the hall's. The quotation lists each charge. Dates and times are in Bangladesh time." },
        { heading: "Your information", body: "Give your real name and a phone number you can be reached on. You may only send requests for yourself or for a person who asked you to." },
        { heading: "Hall details", body: "Halls write their own descriptions. A fact marked Verified was checked on the date shown; it can change afterwards. Check anything important with the hall before paying." },
      ],
    },
    bn: {
      title: "ব্যবহারের শর্তাবলি",
      sections: [
        { heading: "আমরা কারা", body: "VenueFlow পরিচালনা করে Bevelum IT। এখানে বাংলাদেশের কনভেনশন হলের তালিকা থাকে এবং বুকিং রিকোয়েস্ট হলের কাছে পাঠানো হয়। ভেন্যু ও সেবা দেয় হল, VenueFlow নয়।" },
        { heading: "বুকিং রিকোয়েস্ট", body: "রিকোয়েস্ট মানেই বুকিং নয়। হল নিশ্চিত করলে বা হোল্ডে রাখলে তবেই তারিখটি আপনার। নিশ্চিত না করলে হলের নির্ধারিত সময়ে হোল্ড শেষ হয়।" },
        { heading: "মূল্য", body: "দেখানো মূল্য হলের নিজের। কোটেশনে প্রতিটি খরচ আলাদা করে থাকে। সব তারিখ ও সময় বাংলাদেশ সময়ে।" },
        { heading: "আপনার তথ্য", body: "আপনার সঠিক নাম ও যোগাযোগযোগ্য ফোন নম্বর দিন। শুধু নিজের জন্য বা যিনি আপনাকে বলেছেন তাঁর জন্য রিকোয়েস্ট পাঠাবেন।" },
        { heading: "হলের বিবরণ", body: "বিবরণ হল নিজেই লেখে। 'ভেরিফায়েড' লেখা তথ্য দেখানো তারিখে যাচাই করা হয়েছে; পরে তা বদলাতে পারে। টাকা দেওয়ার আগে জরুরি বিষয় হলের সাথে মিলিয়ে নিন।" },
      ],
    },
  },
  privacy: {
    en: {
      title: "Privacy policy",
      sections: [
        { heading: "What we keep", body: "Your name, phone and WhatsApp numbers, email and address if given, your representative's name and number if you book from abroad, your bookings, payments and notes. For hall owners also: trade licence number and TIN." },
        { heading: "Why", body: "To handle your booking, contact you about it, issue quotations and receipts, and check that halls are genuine." },
        { heading: "Who sees it", body: "The staff of the hall you book, and Bevelum IT administrators. We use outside companies to host the website, the database and photos, so data is stored outside Bangladesh. We do not sell it." },
        { heading: "Cookies", body: "Only signed-in hall staff and administrators get a cookie, to keep them signed in." },
        { heading: "How long", body: "While it is needed for your booking and the hall's accounts. Payment records may have to be kept longer by law." },
        { heading: "Deleting your data", body: "Send the request below. We will call the number to confirm it is you, then delete or anonymise what we are not required to keep." },
      ],
    },
    bn: {
      title: "গোপনীয়তা নীতি",
      sections: [
        { heading: "আমরা কী রাখি", body: "আপনার নাম, ফোন ও হোয়াটসঅ্যাপ নম্বর, দিলে ইমেইল ও ঠিকানা, বিদেশ থেকে বুকিং করলে প্রতিনিধির নাম ও নম্বর, আপনার বুকিং, পেমেন্ট ও নোট। হল মালিকের ক্ষেত্রে ট্রেড লাইসেন্স নম্বর ও টিআইএন-ও।" },
        { heading: "কেন", body: "বুকিং পরিচালনা, যোগাযোগ, কোটেশন ও রসিদ দেওয়া এবং হল আসল কিনা যাচাই করার জন্য।" },
        { heading: "কে দেখে", body: "যে হলে বুকিং করেন তার কর্মীরা এবং Bevelum IT-এর অ্যাডমিন। ওয়েবসাইট, ডাটাবেস ও ছবি রাখতে আমরা বাইরের প্রতিষ্ঠান ব্যবহার করি, তাই তথ্য বাংলাদেশের বাইরে থাকে। আমরা তথ্য বিক্রি করি না।" },
        { heading: "কুকি", body: "শুধু লগইন করা হল কর্মী ও অ্যাডমিন লগইন ধরে রাখার কুকি পান।" },
        { heading: "কতদিন", body: "আপনার বুকিং ও হলের হিসাবের জন্য যতদিন দরকার। আইন অনুযায়ী পেমেন্টের রেকর্ড আরও বেশি দিন রাখতে হতে পারে।" },
        { heading: "তথ্য মুছে ফেলা", body: "নিচের ফর্মে অনুরোধ পাঠান। আপনিই কিনা নিশ্চিত করতে আমরা ওই নম্বরে ফোন করব, তারপর যা রাখতে বাধ্য নই তা মুছে বা নামহীন করে দেব।" },
      ],
    },
  },
  refund: {
    en: {
      title: "Cancellation and refund policy",
      sections: [
        { heading: "Who holds your money", body: "VenueFlow does not take payments. You pay the hall directly, and the hall makes any refund." },
        { heading: "Each hall's rules", body: "A hall with written cancellation rules shows them before you send a request. You must accept them, and your booking keeps that copy even if the hall changes its rules later." },
        { heading: "If a hall has no written rules", body: "Ask the hall in writing what happens if you cancel, before you pay anything." },
        { heading: "Security deposit", body: "A deposit is separate from rent and is returned by the hall after the event, less any agreed deductions." },
      ],
    },
    bn: {
      title: "বাতিল ও ফেরত নীতি",
      sections: [
        { heading: "টাকা কার কাছে থাকে", body: "VenueFlow কোনো পেমেন্ট নেয় না। আপনি সরাসরি হলকে টাকা দেন এবং ফেরত দেয় হল।" },
        { heading: "প্রতিটি হলের নিয়ম", body: "যে হলের লিখিত বাতিল নীতি আছে, রিকোয়েস্ট পাঠানোর আগে তা দেখানো হয়। আপনাকে তা মানতে হবে, এবং হল পরে নিয়ম বদলালেও আপনার বুকিংয়ে ওই কপিই থাকে।" },
        { heading: "লিখিত নিয়ম না থাকলে", body: "কোনো টাকা দেওয়ার আগে বাতিল করলে কী হবে তা হলের কাছ থেকে লিখিতভাবে জেনে নিন।" },
        { heading: "সিকিউরিটি ডিপোজিট", body: "ডিপোজিট ভাড়া থেকে আলাদা। অনুষ্ঠানের পর সম্মত কর্তন বাদে হল তা ফেরত দেয়।" },
      ],
    },
  },
};
