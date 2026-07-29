const express = require('express');
const { PrismaClient } = require('@prisma/client');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
const prisma = new PrismaClient();

// Add a comment to a post (protected)
router.post('/:postId', authenticateToken, async (req, res) => {
  const { postId } = req.params;
  const { content } = req.body;
  
  if (!content) return res.status(400).json({ error: 'Comment content is required' });
  
  try {
    const post = await prisma.post.findUnique({ where: { id: Number(postId) } });
    if (!post) return res.status(404).json({ error: 'Post not found' });
    
    const comment = await prisma.comment.create({
      data: {
        content,
        postId: Number(postId),
        authorId: req.user.id
      },
      include: {
        author: { select: { id: true, name: true } }
      }
    });
    res.status(201).json(comment);
  } catch (error) {
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// Delete a comment (protected, only author or post author)
router.delete('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  
  try {
    const comment = await prisma.comment.findUnique({ 
      where: { id: Number(id) },
      include: { post: true }
    });
    
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    
    // Check if the user is the comment author or the post author
    if (comment.authorId !== req.user.id && comment.post.authorId !== req.user.id) {
      return res.status(403).json({ error: 'Unauthorized to delete this comment' });
    }
    
    await prisma.comment.delete({ where: { id: Number(id) } });
    res.json({ message: 'Comment deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete comment' });
  }
});

module.exports = router;
