<?php
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = $_POST['username'] ?? '';
    $password = $_POST['password'] ?? '';

    // Replace with your actual credentials check (ideally hashed in a database)
    if ($username === 'Allah' && $password === 'Allahisone1@') {
        header('Location: https://github.com/mzulqarnainch/to-easy-solution');
        exit();
    } else {
        echo "Invalid username or password.";
    }
}
?>
