<?php
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = $_POST['username'] ?? '';
    $password = $_POST['password'] ?? '';

    // Verify your site's login credentials
    if ($username === 'Allah' && $password === 'Allahisone1@') {
        // Target repository URL
        $repoUrl = 'https://github.com/mzulqarnainch/to-easy-solution';
        
        // Redirect to GitHub's login page with the return_to parameter
        $githubLoginUrl = 'https://github.com/login?return_to=' . urlencode($repoUrl);
        
        header('Location: ' . $githubLoginUrl);
        exit();
    } else {
        echo "Invalid username or password.";
    }
}
?>
