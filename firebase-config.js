<script type="module">
  // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
  import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  // For Firebase JS SDK v7.20.0 and later, measurementId is optional
  const firebaseConfig = {
    apiKey: "AIzaSyCjofVLb5FKGL33igmkm5y2llWnQtPDiZo",
    authDomain: "bkm-gpa.firebaseapp.com",
    projectId: "bkm-gpa",
    storageBucket: "bkm-gpa.firebasestorage.app",
    messagingSenderId: "977572966404",
    appId: "1:977572966404:web:3bd79d124ff7753e698551",
    measurementId: "G-NY9S105N3Z"
  };

  // Initialize Firebase
  const app = initializeApp(firebaseConfig);
  const analytics = getAnalytics(app);
</script>
